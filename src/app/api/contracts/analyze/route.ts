import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditLog, getDb } from "@/db";
import type { Vendor } from "@/db/schema";
import { seedDatabase } from "@/db/seed";
import { analyzeContractDraft } from "@/lib/ai-engine";

const analyzeSchema = z.object({
  contractNumber: z.string().min(2),
  vendorId: z.number().int().positive(),
  title: z.string().min(3),
  itemName: z.string().min(2),
  agreedUnitPrice: z.number().nonnegative(),
  paymentTerms: z.string().min(2).default("Net 30"),
  draftText: z.string().min(10),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = analyzeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: "Invalid contract payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const db = getDb();
    seedDatabase(db);

    const vendor = db
      .prepare("SELECT * FROM vendors WHERE id = ?")
      .get(parsed.data.vendorId) as unknown as Vendor | undefined;

    if (!vendor) {
      return NextResponse.json(
        { ok: false, message: "Vendor not found" },
        { status: 404 }
      );
    }

    let finalContractNumber = parsed.data.contractNumber.trim();
    const existing = db
      .prepare("SELECT id FROM contracts WHERE contract_number = ?")
      .get(finalContractNumber) as { id: number } | undefined;
    if (existing) {
      finalContractNumber = `${finalContractNumber}-${String(Date.now()).slice(-4)}`;
    }

    const analysis = await analyzeContractDraft({
      contractNumber: finalContractNumber,
      vendorName: vendor.name,
      title: parsed.data.title,
      draftText: parsed.data.draftText,
    });

    const status =
      analysis.clauses.length > 0 ? "needs_redline" : "active";
    const now = new Date().toISOString();
    const clausesJson = JSON.stringify(analysis.clauses);

    const result = db
      .prepare(
        `
      INSERT INTO contracts (
        contract_number, vendor_id, title, item_name, agreed_unit_price,
        volume_discount_pct, payment_terms, valid_until, risk_score,
        risk_level, status, clauses_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        finalContractNumber,
        vendor.id,
        parsed.data.title,
        parsed.data.itemName,
        parsed.data.agreedUnitPrice,
        0,
        parsed.data.paymentTerms,
        "2027-12-31",
        analysis.riskScore,
        analysis.riskLevel,
        status,
        clausesJson,
        now
      );

    const contractId = Number(result.lastInsertRowid);

    const auditLog = appendAuditLog(db, {
      entityType: "contract",
      entityId: finalContractNumber,
      action: "CONTRACT_AI_ANALYZED",
      actorName: "DocuVerify Legal Agent",
      actorRole: "Contract Intelligence",
      actorType: "ai_agent",
      details: {
        aiMode: analysis.mode,
        vendor: vendor.name,
        riskScore: analysis.riskScore,
        riskLevel: analysis.riskLevel,
        deviationsFound: analysis.clauses.length,
      },
      createdAt: now,
    });

    return NextResponse.json({
      ok: true,
      mode: analysis.mode,
      contract: {
        id: contractId,
        contract_number: finalContractNumber,
        vendor_id: vendor.id,
        vendor_name: vendor.name,
        vendor_city: vendor.city,
        title: parsed.data.title,
        item_name: parsed.data.itemName,
        agreed_unit_price: parsed.data.agreedUnitPrice,
        volume_discount_pct: 0,
        payment_terms: parsed.data.paymentTerms,
        valid_until: "2027-12-31",
        risk_score: analysis.riskScore,
        risk_level: analysis.riskLevel,
        status,
        clauses_json: clausesJson,
        clauses: analysis.clauses,
        created_at: now,
      },
      auditLog,
    });
  } catch (error) {
    console.error("Failed to analyze contract draft:", error);
    return NextResponse.json(
      { ok: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}
