export interface ContractClause {
  id: string;
  article: string;
  title: string;
  vendorDraft: string;
  aiRedline: string;
  playbookRef: string;
  riskLevel: "low" | "medium" | "high";
  status: "flagged" | "accepted" | "rejected";
  rationale: string;
}

export interface Vendor {
  id: number;
  code: string;
  name: string;
  city: string;
  npwp: string;
  esg_score: number;
  iso14001_status: "valid" | "expiring" | "expired" | "missing";
  iso14001_expiry: string;
  tkdn_percent: number;
  halal_cert: string | null;
  carbon_rating: string;
  recommended_alternative: string | null;
  created_at: string;
}

export interface Contract {
  id: number;
  contract_number: string;
  vendor_id: number;
  title: string;
  item_name: string;
  agreed_unit_price: number;
  volume_discount_pct: number;
  payment_terms: string;
  valid_until: string;
  risk_score: number;
  risk_level: "low" | "medium" | "high";
  status: "active" | "needs_redline" | "approved";
  clauses_json: string;
  created_at: string;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  contract_id: number;
  vendor_id: number;
  item_name: string;
  qty_ordered: number;
  unit_price: number;
  total_amount: number;
  status: "issued" | "partially_received" | "completed";
  issued_at: string;
}

export interface GoodsReceipt {
  id: number;
  bast_number: string;
  po_id: number;
  vendor_id: number;
  item_name: string;
  qty_received: number;
  condition_notes: string;
  received_by: string;
  received_at: string;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  efaktur_number: string;
  efaktur_valid: number;
  po_id: number;
  contract_id: number;
  bast_id: number;
  vendor_id: number;
  item_name: string;
  qty_billed: number;
  unit_price: number;
  subtotal: number;
  ppn_amount: number;
  total_amount: number;
  bank_account: string;
  status: "pending" | "touchless_approved" | "hitl_review" | "rejected";
  uploaded_at: string;
}

export interface MatchingResult {
  id: number;
  invoice_id: number;
  contract_id: number;
  po_id: number;
  bast_id: number;
  overall_status: "touchless_approved" | "hitl_review" | "rejected" | "approved_exception";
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

export interface AuditLog {
  id: number;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_name: string;
  actor_role: string;
  actor_type: "ai_agent" | "human" | "system";
  details_json: string;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export interface AppSetting {
  key: string;
  value: string;
  updated_at: string;
}

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS vendors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  npwp TEXT NOT NULL,
  esg_score INTEGER NOT NULL DEFAULT 0,
  iso14001_status TEXT NOT NULL DEFAULT 'valid',
  iso14001_expiry TEXT NOT NULL,
  tkdn_percent REAL NOT NULL DEFAULT 0,
  halal_cert TEXT,
  carbon_rating TEXT NOT NULL DEFAULT 'B',
  recommended_alternative TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_number TEXT NOT NULL UNIQUE,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  item_name TEXT NOT NULL,
  agreed_unit_price REAL NOT NULL,
  volume_discount_pct REAL NOT NULL DEFAULT 0,
  payment_terms TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  risk_score INTEGER NOT NULL DEFAULT 0,
  risk_level TEXT NOT NULL DEFAULT 'low',
  status TEXT NOT NULL DEFAULT 'active',
  clauses_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_number TEXT NOT NULL UNIQUE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  qty_ordered INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  total_amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'issued',
  issued_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bast_number TEXT NOT NULL UNIQUE,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  qty_received INTEGER NOT NULL,
  condition_notes TEXT NOT NULL,
  received_by TEXT NOT NULL,
  received_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  efaktur_number TEXT NOT NULL,
  efaktur_valid INTEGER NOT NULL DEFAULT 1,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  bast_id INTEGER NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  qty_billed INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  subtotal REAL NOT NULL,
  ppn_amount REAL NOT NULL,
  total_amount REAL NOT NULL,
  bank_account TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  uploaded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matching_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  bast_id INTEGER NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  overall_status TEXT NOT NULL,
  price_variance_amount REAL NOT NULL DEFAULT 0,
  price_variance_pct REAL NOT NULL DEFAULT 0,
  qty_variance INTEGER NOT NULL DEFAULT 0,
  tax_valid INTEGER NOT NULL DEFAULT 1,
  duplicate_detected INTEGER NOT NULL DEFAULT 0,
  tolerance_pct REAL NOT NULL DEFAULT 0.1,
  tolerance_idr REAL NOT NULL DEFAULT 100,
  xai_reason TEXT NOT NULL,
  citation_ref TEXT NOT NULL,
  highlights_json TEXT NOT NULL DEFAULT '{}',
  decision_by TEXT,
  decision_action TEXT,
  decision_note TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;
