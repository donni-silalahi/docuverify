import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditLog, getDb } from "@/db";

const decisionSchema = z.object({
  action: z.enum(["approve_exception", "reject", "clarify_vendor"]),
  reviewerName: z.string().min(1),
  reviewerRole: z.string().min(1),
  note: z.string().optional(),
  emailBody: z.string().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const matchingId = Number(id);
    if (!Number.isInteger(matchingId) || matchingId <= 0) {
      return NextResponse.json(
        { ok: false, message: "Invalid matching ID" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = decisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: "Invalid payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const db = getDb();
    const record = db
      .prepare(
        `
        SELECT mr.id, mr.invoice_id, mr.overall_status, i.invoice_number, v.name AS vendor_name
        FROM matching_results mr
        JOIN invoices i ON i.id = mr.invoice_id
        JOIN vendors v ON v.id = i.vendor_id
        WHERE mr.id = ?
      `
      )
      .get(matchingId) as
      | {
          id: number;
          invoice_id: number;
          overall_status: string;
          invoice_number: string;
          vendor_name: string;
        }
      | undefined;

    if (!record) {
      return NextResponse.json(
        { ok: false, message: "Matching record not found" },
        { status: 404 }
      );
    }

    const { action, reviewerName, reviewerRole, note, emailBody } = parsed.data;
    const now = new Date().toISOString();

    let nextMatchingStatus = record.overall_status;
    let nextInvoiceStatus: string | null = null;
    let auditAction = "HITL_DECISION";

    if (action === "approve_exception") {
      nextMatchingStatus = "approved_exception";
      nextInvoiceStatus = "touchless_approved";
      auditAction = "HITL_EXCEPTION_APPROVED";
    } else if (action === "reject") {
      nextMatchingStatus = "rejected";
      nextInvoiceStatus = "rejected";
      auditAction = "HITL_REJECTED";
    } else if (action === "clarify_vendor") {
      nextMatchingStatus = "hitl_review";
      auditAction = "VENDOR_CLARIFICATION_SENT";
    }

    db.prepare(
      `
      UPDATE matching_results
      SET overall_status = ?,
          decision_by = ?,
          decision_action = ?,
          decision_note = ?,
          decided_at = ?
      WHERE id = ?
    `
    ).run(
      nextMatchingStatus,
      `${reviewerName} (${reviewerRole})`,
      action,
      note ?? emailBody ?? "",
      now,
      matchingId
    );

    if (nextInvoiceStatus) {
      db.prepare("UPDATE invoices SET status = ? WHERE id = ?").run(
        nextInvoiceStatus,
        record.invoice_id
      );
    }

    const auditLog = appendAuditLog(db, {
      entityType: "invoice",
      entityId: record.invoice_number,
      action: auditAction,
      actorName: reviewerName,
      actorRole: reviewerRole,
      actorType: "human",
      details: {
        matchingId,
        vendor: record.vendor_name,
        previousStatus: record.overall_status,
        newStatus: nextMatchingStatus,
        note: note ?? null,
        emailSent: action === "clarify_vendor" ? emailBody ?? null : null,
      },
      createdAt: now,
    });

    return NextResponse.json({
      ok: true,
      matchingId,
      action,
      newStatus: nextMatchingStatus,
      auditLog,
    });
  } catch (error) {
    console.error("Failed to record HITL decision:", error);
    return NextResponse.json(
      { ok: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}
