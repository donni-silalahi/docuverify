import { createHash } from "node:crypto";
import { getDb } from "@/db";
import type {
  AuditLog,
  Contract,
  ContractClause,
  Vendor,
} from "@/db/schema";
import { seedDatabase } from "@/db/seed";

export interface SidebarSummary {
  totalDocs: number;
  matchingCount: number;
  hitlPending: number;
  highRiskContracts: number;
  touchlessCount: number;
  touchlessRatePct: number;
  totalVendors: number;
  avgEsgScore: number;
  esgCompliantPct: number;
}

export interface MatchingDetailRow {
  id: number;
  invoice_id: number;
  invoice_number: string;
  efaktur_number: string;
  efaktur_valid: number;
  invoice_item_name: string;
  qty_billed: number;
  invoice_unit_price: number;
  subtotal: number;
  ppn_amount: number;
  total_amount: number;
  bank_account: string;
  invoice_status: string;
  uploaded_at: string;
  vendor_id: number;
  vendor_code: string;
  vendor_name: string;
  vendor_city: string;
  vendor_npwp: string;
  contract_id: number;
  contract_number: string;
  contract_title: string;
  agreed_unit_price: number;
  volume_discount_pct: number;
  payment_terms: string;
  valid_until: string;
  po_id: number;
  po_number: string;
  qty_ordered: number;
  po_unit_price: number;
  po_total_amount: number;
  bast_id: number;
  bast_number: string;
  qty_received: number;
  condition_notes: string;
  received_by: string;
  overall_status: string;
  price_variance_amount: number;
  price_variance_pct: number;
  qty_variance: number;
  tax_valid: number;
  duplicate_detected: number;
  tolerance_pct: number;
  tolerance_idr: number;
  xai_reason: string;
  citation_ref: string;
  highlights_json: string;
  decision_by: string | null;
  decision_action: string | null;
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface ContractWithVendor extends Contract {
  vendor_name: string;
  vendor_city: string;
  clauses: ContractClause[];
}

export interface AuditVerificationResult {
  chainValid: boolean;
  totalEntries: number;
  entries: AuditLog[];
}

function getSeededDb() {
  const db = getDb();
  seedDatabase(db);
  return db;
}

/** Convert node:sqlite null-prototype row objects into plain JS objects for RSC serialization. */
function toPlainRows<T extends object>(rows: unknown[]): T[] {
  return rows.map((row) => ({ ...(row as T) }));
}

export function getSidebarSummary(): SidebarSummary {
  const db = getSeededDb();

  const matchingCount = (
    db.prepare("SELECT COUNT(*) AS count FROM matching_results").get() as {
      count: number;
    }
  ).count;

  const contractCount = (
    db.prepare("SELECT COUNT(*) AS count FROM contracts").get() as {
      count: number;
    }
  ).count;

  const hitlPending = (
    db
      .prepare(
        "SELECT COUNT(*) AS count FROM matching_results WHERE overall_status = 'hitl_review'"
      )
      .get() as { count: number }
  ).count;

  const highRiskContracts = (
    db
      .prepare(
        "SELECT COUNT(*) AS count FROM contracts WHERE risk_level = 'high'"
      )
      .get() as { count: number }
  ).count;

  const touchlessCount = (
    db
      .prepare(
        "SELECT COUNT(*) AS count FROM matching_results WHERE overall_status IN ('touchless_approved', 'approved_exception')"
      )
      .get() as { count: number }
  ).count;

  const totalVendors = (
    db.prepare("SELECT COUNT(*) AS count FROM vendors").get() as {
      count: number;
    }
  ).count;

  const avgEsgScore = Math.round(
    (
      db
        .prepare("SELECT COALESCE(AVG(esg_score), 0) AS avg FROM vendors")
        .get() as { avg: number }
    ).avg
  );

  const validIsoVendors = (
    db
      .prepare(
        "SELECT COUNT(*) AS count FROM vendors WHERE iso14001_status = 'valid'"
      )
      .get() as { count: number }
  ).count;

  return {
    totalDocs: matchingCount + contractCount,
    matchingCount,
    hitlPending,
    highRiskContracts,
    touchlessCount,
    touchlessRatePct:
      matchingCount > 0
        ? Number(((touchlessCount / matchingCount) * 100).toFixed(1))
        : 0,
    totalVendors,
    avgEsgScore,
    esgCompliantPct:
      totalVendors > 0
        ? Math.round((validIsoVendors / totalVendors) * 100)
        : 0,
  };
}

export function getMatchingDetails(): MatchingDetailRow[] {
  const db = getSeededDb();
  const rows = db
    .prepare(
      `
      SELECT
        mr.id,
        i.id AS invoice_id,
        i.invoice_number,
        i.efaktur_number,
        i.efaktur_valid,
        i.item_name AS invoice_item_name,
        i.qty_billed,
        i.unit_price AS invoice_unit_price,
        i.subtotal,
        i.ppn_amount,
        i.total_amount,
        i.bank_account,
        i.status AS invoice_status,
        i.uploaded_at,
        v.id AS vendor_id,
        v.code AS vendor_code,
        v.name AS vendor_name,
        v.city AS vendor_city,
        v.npwp AS vendor_npwp,
        c.id AS contract_id,
        c.contract_number,
        c.title AS contract_title,
        c.agreed_unit_price,
        c.volume_discount_pct,
        c.payment_terms,
        c.valid_until,
        po.id AS po_id,
        po.po_number,
        po.qty_ordered,
        po.unit_price AS po_unit_price,
        po.total_amount AS po_total_amount,
        gr.id AS bast_id,
        gr.bast_number,
        gr.qty_received,
        gr.condition_notes,
        gr.received_by,
        mr.overall_status,
        mr.price_variance_amount,
        mr.price_variance_pct,
        mr.qty_variance,
        mr.tax_valid,
        mr.duplicate_detected,
        mr.tolerance_pct,
        mr.tolerance_idr,
        mr.xai_reason,
        mr.citation_ref,
        mr.highlights_json,
        mr.decision_by,
        mr.decision_action,
        mr.decision_note,
        mr.decided_at,
        mr.created_at
      FROM matching_results mr
      JOIN invoices i ON i.id = mr.invoice_id
      JOIN vendors v ON v.id = i.vendor_id
      JOIN contracts c ON c.id = mr.contract_id
      JOIN purchase_orders po ON po.id = mr.po_id
      JOIN goods_receipts gr ON gr.id = mr.bast_id
      ORDER BY
        CASE WHEN mr.overall_status = 'hitl_review' THEN 0 ELSE 1 END,
        mr.id ASC
    `
    )
    .all();
  return toPlainRows<MatchingDetailRow>(rows);
}

export function getContractsWithVendors(): ContractWithVendor[] {
  const db = getSeededDb();
  const rows = db
    .prepare(
      `
      SELECT c.*, v.name AS vendor_name, v.city AS vendor_city
      FROM contracts c
      JOIN vendors v ON v.id = c.vendor_id
      ORDER BY c.risk_score DESC, c.id ASC
    `
    )
    .all() as unknown as (Contract & {
    vendor_name: string;
    vendor_city: string;
  })[];

  return rows.map((row) => {
    let clauses: ContractClause[] = [];
    try {
      clauses = JSON.parse(row.clauses_json) as ContractClause[];
    } catch {
      clauses = [];
    }
    return {
      ...row,
      clauses,
    };
  });
}

export function getAppSettings(): Record<string, string> {
  const db = getSeededDb();
  const rows = db
    .prepare("SELECT key, value FROM app_settings")
    .all() as unknown as { key: string; value: string }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function getOverviewData() {
  const summary = getSidebarSummary();
  const queue = getMatchingDetails();
  const contracts = getContractsWithVendors();
  const settings = getAppSettings();

  const leakagePreventedIdr = queue
    .filter(
      (q) =>
        q.overall_status === "hitl_review" || q.overall_status === "rejected"
    )
    .reduce((sum, q) => sum + q.price_variance_amount, 0);

  return {
    summary,
    kpis: {
      touchlessRatePct: summary.touchlessRatePct,
      avgCycleTimeHours: 3.2,
      leakagePreventedIdr,
      hitlPending: summary.hitlPending,
      esgCompliantPct: summary.esgCompliantPct,
    },
    queue,
    contracts,
    settings,
  };
}

export function getVendors(): Vendor[] {
  const db = getSeededDb();
  const rows = db
    .prepare(
      `
      SELECT * FROM vendors
      ORDER BY
        CASE WHEN iso14001_status != 'valid' THEN 0 ELSE 1 END,
        esg_score ASC
    `
    )
    .all();
  return toPlainRows<Vendor>(rows);
}

export function getAuditTrailWithVerification(): AuditVerificationResult {
  const db = getSeededDb();
  const ascEntries = toPlainRows<AuditLog>(
    db.prepare("SELECT * FROM audit_logs ORDER BY id ASC").all()
  );

  let chainValid = true;
  let expectedPrevHash = "GENESIS";

  for (const entry of ascEntries) {
    if (entry.prev_hash !== expectedPrevHash) {
      chainValid = false;
      break;
    }
    const payload = [
      entry.prev_hash,
      entry.created_at,
      entry.entity_type,
      entry.entity_id,
      entry.action,
      entry.actor_name,
      entry.actor_role,
      entry.actor_type,
      entry.details_json,
    ].join("|");
    const recomputed = createHash("sha256").update(payload).digest("hex");
    if (recomputed !== entry.entry_hash) {
      chainValid = false;
      break;
    }
    expectedPrevHash = entry.entry_hash;
  }

  return {
    chainValid,
    totalEntries: ascEntries.length,
    entries: [...ascEntries].reverse(),
  };
}
