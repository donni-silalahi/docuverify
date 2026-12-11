import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { seedDatabase } from "@/db/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const counts = seedDatabase(db);

    const queue = db
      .prepare(
        `
        SELECT
          mr.id,
          i.invoice_number,
          i.efaktur_number,
          i.item_name,
          i.subtotal,
          i.total_amount,
          i.status AS invoice_status,
          v.code AS vendor_code,
          v.name AS vendor_name,
          v.city AS vendor_city,
          c.contract_number,
          po.po_number,
          gr.bast_number,
          mr.overall_status,
          mr.price_variance_amount,
          mr.price_variance_pct,
          mr.qty_variance,
          mr.duplicate_detected,
          mr.xai_reason,
          mr.citation_ref,
          mr.created_at
        FROM matching_results mr
        JOIN invoices i ON i.id = mr.invoice_id
        JOIN vendors v ON v.id = i.vendor_id
        JOIN contracts c ON c.id = mr.contract_id
        JOIN purchase_orders po ON po.id = mr.po_id
        JOIN goods_receipts gr ON gr.id = mr.bast_id
        ORDER BY mr.id ASC
      `
      )
      .all();

    const highRiskContracts = (
      db
        .prepare(
          "SELECT COUNT(*) AS count FROM contracts WHERE risk_level = 'high'"
        )
        .get() as { count: number }
    ).count;

    const hitlPending = (
      db
        .prepare(
          "SELECT COUNT(*) AS count FROM matching_results WHERE overall_status = 'hitl_review'"
        )
        .get() as { count: number }
    ).count;

    const touchlessCount = (
      db
        .prepare(
          "SELECT COUNT(*) AS count FROM matching_results WHERE overall_status = 'touchless_approved'"
        )
        .get() as { count: number }
    ).count;

    const leakagePreventedIdr = (
      db
        .prepare(
          "SELECT COALESCE(SUM(price_variance_amount), 0) AS total FROM matching_results WHERE overall_status = 'hitl_review'"
        )
        .get() as { total: number }
    ).total;

    const avgEsgScore = Math.round(
      (
        db
          .prepare("SELECT COALESCE(AVG(esg_score), 0) AS avg FROM vendors")
          .get() as { avg: number }
      ).avg
    );

    const kpis = {
      touchlessRatePct:
        counts.matchingResults > 0
          ? Number(((touchlessCount / counts.matchingResults) * 100).toFixed(1))
          : 0,
      avgCycleTimeHours: 3.2,
      leakagePreventedIdr,
      hitlPending,
      highRiskContracts,
      avgEsgScore,
    };

    return NextResponse.json({
      status: "ok",
      counts,
      kpis,
      queue,
    });
  } catch (error) {
    console.error("Failed to load overview:", error);
    return NextResponse.json(
      { status: "error", message: "Failed to load overview data" },
      { status: 500 }
    );
  }
}
