import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditLog, getDb } from "@/db";
import type { Contract, ContractClause } from "@/db/schema";

const redlineSchema = z.object({
  mode: z.enum(["accept_clause", "reject_clause", "accept_all"]),
  clauseId: z.string().optional(),
  reviewerName: z.string().min(1).default("Sari Dewi"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const contractId = Number(id);
    if (!Number.isInteger(contractId) || contractId <= 0) {
      return NextResponse.json(
        { ok: false, message: "Invalid contract ID" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = redlineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: "Invalid payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const db = getDb();
    const contract = db
      .prepare("SELECT * FROM contracts WHERE id = ?")
      .get(contractId) as unknown as Contract | undefined;

    if (!contract) {
      return NextResponse.json(
        { ok: false, message: "Contract not found" },
        { status: 404 }
      );
    }

    let clauses: ContractClause[] = [];
    try {
      clauses = JSON.parse(contract.clauses_json) as ContractClause[];
    } catch {
      clauses = [];
    }

    const { mode, clauseId, reviewerName } = parsed.data;
    if ((mode === "accept_clause" || mode === "reject_clause") && !clauseId) {
      return NextResponse.json(
        { ok: false, message: "clauseId is required for clause updates" },
        { status: 400 }
      );
    }

    const updatedClauses = clauses.map((clause) => {
      if (mode === "accept_all") {
        return { ...clause, status: "accepted" as const };
      }
      if (clause.id === clauseId) {
        return {
          ...clause,
          status:
            mode === "accept_clause"
              ? ("accepted" as const)
              : ("rejected" as const),
        };
      }
      return clause;
    });

    const unresolvedCount = updatedClauses.filter(
      (c) => c.status === "flagged" || c.status === "rejected"
    ).length;

    let riskScore = 22;
    let riskLevel: "low" | "medium" | "high" = "low";
    let status: "active" | "needs_redline" | "approved" = "approved";

    if (unresolvedCount >= 2) {
      riskScore = 78;
      riskLevel = "high";
      status = "needs_redline";
    } else if (unresolvedCount === 1) {
      riskScore = 48;
      riskLevel = "medium";
      status = "needs_redline";
    }

    const updatedClausesJson = JSON.stringify(updatedClauses);

    db.prepare(
      `
      UPDATE contracts
      SET clauses_json = ?,
          risk_score = ?,
          risk_level = ?,
          status = ?
      WHERE id = ?
    `
    ).run(updatedClausesJson, riskScore, riskLevel, status, contractId);

    const auditLog = appendAuditLog(db, {
      entityType: "contract",
      entityId: contract.contract_number,
      action: "CONTRACT_REDLINE_UPDATED",
      actorName: reviewerName,
      actorRole: "Corporate Legal Counsel",
      actorType: "human",
      details: {
        mode,
        clauseId: clauseId ?? null,
        unresolvedDeviations: unresolvedCount,
        newRiskScore: riskScore,
        newRiskLevel: riskLevel,
        newStatus: status,
      },
    });

    return NextResponse.json({
      ok: true,
      contract: {
        ...contract,
        clauses_json: updatedClausesJson,
        clauses: updatedClauses,
        risk_score: riskScore,
        risk_level: riskLevel,
        status,
      },
      auditLog,
    });
  } catch (error) {
    console.error("Failed to update contract redline:", error);
    return NextResponse.json(
      { ok: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}
