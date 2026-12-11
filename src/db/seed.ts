import type { DatabaseSync } from "node:sqlite";
import { appendAuditLog, getDb } from "@/db/index";
import type { ContractClause } from "@/db/schema";

export interface SeedSummary {
  vendors: number;
  contracts: number;
  purchaseOrders: number;
  goodsReceipts: number;
  invoices: number;
  matchingResults: number;
  auditLogs: number;
}

/** Seed realistic Indonesian B2B procurement, contract, matching, and ESG data. */
export function seedDatabase(
  db: DatabaseSync,
  options: { reset?: boolean } = {}
): SeedSummary {
  const existingCount = (
    db.prepare("SELECT COUNT(*) AS count FROM vendors").get() as {
      count: number;
    }
  ).count;

  if (existingCount > 0 && !options.reset) {
    return getCounts(db);
  }

  if (options.reset) {
    db.exec(`
      DELETE FROM matching_results;
      DELETE FROM invoices;
      DELETE FROM goods_receipts;
      DELETE FROM purchase_orders;
      DELETE FROM contracts;
      DELETE FROM vendors;
      DELETE FROM audit_logs;
      DELETE FROM app_settings;
      DELETE FROM sqlite_sequence WHERE name IN (
        'vendors', 'contracts', 'purchase_orders', 'goods_receipts',
        'invoices', 'matching_results', 'audit_logs'
      );
    `);
  }

  const now = "2026-12-10T09:00:00.000Z";

  // 1. App settings (Dynamic Tolerance Rules)
  const insertSetting = db.prepare(
    "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)"
  );
  insertSetting.run("tolerance_idr", "100", now);
  insertSetting.run("tolerance_pct", "0.1", now);
  insertSetting.run("hitl_threshold_pct", "0.5", now);

  // 2. Vendors (4)
  const insertVendor = db.prepare(`
    INSERT INTO vendors (
      code, name, city, npwp, esg_score, iso14001_status,
      iso14001_expiry, tkdn_percent, halal_cert, carbon_rating,
      recommended_alternative, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const v1 = Number(
    insertVendor.run(
      "VND-NT-01",
      "PT Nusantara Tech",
      "Jakarta",
      "01.234.567.8-012.000",
      91,
      "valid",
      "2027-12-31",
      45,
      null,
      "A",
      null,
      now
    ).lastInsertRowid
  );

  const v2 = Number(
    insertVendor.run(
      "VND-KM-02",
      "CV Karya Mandiri",
      "Surabaya",
      "02.345.678.9-611.000",
      88,
      "valid",
      "2027-08-15",
      52,
      "ID35110001294821024",
      "A-",
      null,
      now
    ).lastInsertRowid
  );

  const v3 = Number(
    insertVendor.run(
      "VND-GS-03",
      "PT Global Supply",
      "Bandung",
      "03.456.789.0-423.000",
      58,
      "expiring",
      "2026-12-24",
      22,
      null,
      "C",
      "CV Hijau Lestari (Jakarta, -32% CO2, ISO 14001 Valid 2028)",
      now
    ).lastInsertRowid
  );

  const v4 = Number(
    insertVendor.run(
      "VND-SL-04",
      "PT Sinar Logistik",
      "Semarang",
      "04.567.890.1-503.000",
      85,
      "valid",
      "2028-03-20",
      40,
      null,
      "B+",
      null,
      now
    ).lastInsertRowid
  );

  // 3. Contracts (3)
  const msaClauses: ContractClause[] = [
    {
      id: "clause-8-4",
      article: "Pasal 8.4",
      title: "Perpanjangan Otomatis (Auto-Renewal)",
      vendorDraft:
        "Kontrak diperpanjang otomatis selama 12 bulan tanpa pemberitahuan tertulis dari salah satu pihak.",
      aiRedline:
        "Perpanjangan kontrak memerlukan persetujuan tertulis kedua belah pihak minimal 30 hari sebelum masa berlaku berakhir.",
      playbookRef: "Legal Playbook Pasal 4.1 — Larangan Evergreen Auto-Renewal",
      riskLevel: "high",
      status: "flagged",
      rationale:
        "Klausul perpanjangan otomatis tanpa notifikasi mengikat perusahaan secara sepihak selama 12 bulan.",
    },
    {
      id: "clause-11-2",
      article: "Pasal 11.2",
      title: "Denda Keterlambatan Sepihak (Late Penalty)",
      vendorDraft:
        "Keterlambatan pembayaran dikenakan denda 0.5% per hari tanpa batas maksimal.",
      aiRedline:
        "Denda keterlambatan maksimal 0.1% per hari dari nilai tagihan tertunggak, dengan batas kumulatif maksimal 5%.",
      playbookRef: "Legal Playbook Pasal 9.3 — Batas Penalti Pembayaran",
      riskLevel: "high",
      status: "flagged",
      rationale:
        "Tarif penalti 0.5%/hari tanpa batas maksimal jauh melampaui batas standar korporasi (0.1%/hari, cap 5%).",
    },
  ];

  const insertContract = db.prepare(`
    INSERT INTO contracts (
      contract_number, vendor_id, title, item_name, agreed_unit_price,
      volume_discount_pct, payment_terms, valid_until, risk_score,
      risk_level, status, clauses_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const c1 = Number(
    insertContract.run(
      "Kontrak No. 042",
      v1,
      "Perjanjian Pengadaan Perangkat IT Kantor 2026",
      "Laptop Tipe X",
      14_800_000,
      5,
      "Net 30",
      "2026-12-31",
      18,
      "low",
      "active",
      JSON.stringify([]),
      now
    ).lastInsertRowid
  );

  const c2 = Number(
    insertContract.run(
      "Kontrak No. 038",
      v2,
      "Perjanjian Pengadaan Furnitur & Workstation",
      "Workstation Ergonomic Set",
      4_200_000,
      0,
      "Net 30",
      "2027-06-30",
      12,
      "low",
      "active",
      JSON.stringify([]),
      now
    ).lastInsertRowid
  );

  const c3 = Number(
    insertContract.run(
      "MSA-2026-019",
      v3,
      "Master Service Agreement — Office Supply & Consumables",
      "Office Consumables Bundle",
      250_000,
      0,
      "Net 14",
      "2027-03-31",
      78,
      "high",
      "needs_redline",
      JSON.stringify(msaClauses),
      now
    ).lastInsertRowid
  );

  const c4 = Number(
    insertContract.run(
      "Kontrak No. 051",
      v4,
      "Perjanjian Layanan Distribusi & Logistik Q4",
      "Logistics Batch Q4",
      88_000_000,
      0,
      "Net 30",
      "2027-01-31",
      15,
      "low",
      "active",
      JSON.stringify([]),
      now
    ).lastInsertRowid
  );

  // 4. Purchase Orders (4)
  const insertPo = db.prepare(`
    INSERT INTO purchase_orders (
      po_number, contract_id, vendor_id, item_name, qty_ordered,
      unit_price, total_amount, status, issued_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const po1 = Number(
    insertPo.run(
      "PO-2026-0398",
      c1,
      v1,
      "Laptop Tipe X",
      10,
      14_800_000,
      148_000_000,
      "completed",
      "2026-12-01T08:00:00.000Z"
    ).lastInsertRowid
  );

  const po2 = Number(
    insertPo.run(
      "PO-2026-0399",
      c2,
      v2,
      "Workstation Ergonomic Set",
      10,
      4_200_000,
      42_000_000,
      "completed",
      "2026-12-02T08:00:00.000Z"
    ).lastInsertRowid
  );

  const po3 = Number(
    insertPo.run(
      "PO-2026-0412",
      c4,
      v4,
      "Logistics Batch Q4",
      1,
      88_000_000,
      88_000_000,
      "completed",
      "2026-12-04T09:30:00.000Z"
    ).lastInsertRowid
  );

  const po4 = Number(
    insertPo.run(
      "PO-2026-0415",
      c3,
      v3,
      "Office Consumables Bundle",
      100,
      250_000,
      25_000_000,
      "completed",
      "2026-12-06T10:00:00.000Z"
    ).lastInsertRowid
  );

  // 5. Goods Receipts / BAST (4)
  const insertBast = db.prepare(`
    INSERT INTO goods_receipts (
      bast_number, po_id, vendor_id, item_name, qty_received,
      condition_notes, received_by, received_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const b1 = Number(
    insertBast.run(
      "BAST-2026-0112",
      po1,
      v1,
      "Laptop Tipe X",
      10,
      "10 unit diterima lengkap dalam kondisi segel pabrik",
      "Andi Pratama (IT Asset)",
      "2026-12-07T14:00:00.000Z"
    ).lastInsertRowid
  );

  const b2 = Number(
    insertBast.run(
      "BAST-2026-0113",
      po2,
      v2,
      "Workstation Ergonomic Set",
      10,
      "10 set terpasang dan lolos QC",
      "Dewi Kusuma (GA)",
      "2026-12-08T11:00:00.000Z"
    ).lastInsertRowid
  );

  const b3 = Number(
    insertBast.run(
      "BAST-2026-0114",
      po3,
      v4,
      "Logistics Batch Q4",
      1,
      "Pengiriman 4 hub regional selesai sesuai SLA",
      "Budi Santoso (Ops)",
      "2026-12-09T10:15:00.000Z"
    ).lastInsertRowid
  );

  const b4 = Number(
    insertBast.run(
      "BAST-2026-0115",
      po4,
      v3,
      "Office Consumables Bundle",
      100,
      "Diterima 100 paket (sisa 20 paket backorder belum dikirim)",
      "Dewi Kusuma (GA)",
      "2026-12-09T15:30:00.000Z"
    ).lastInsertRowid
  );

  // 6. Invoices (5)
  const insertInv = db.prepare(`
    INSERT INTO invoices (
      invoice_number, efaktur_number, efaktur_valid, po_id, contract_id,
      bast_id, vendor_id, item_name, qty_billed, unit_price, subtotal,
      ppn_amount, total_amount, bank_account, status, uploaded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const inv1 = Number(
    insertInv.run(
      "INV-2026-0891",
      "010.004-26.88192011",
      1,
      po1,
      c1,
      b1,
      v1,
      "Laptop Tipe X",
      10,
      15_500_000,
      155_000_000,
      17_050_000,
      172_050_000,
      "BCA 204-8891021 a.n. PT Nusantara Tech",
      "hitl_review",
      "2026-12-10T07:12:00.000Z"
    ).lastInsertRowid
  );

  const inv2 = Number(
    insertInv.run(
      "INV-2026-0890",
      "010.004-26.88191844",
      1,
      po2,
      c2,
      b2,
      v2,
      "Workstation Ergonomic Set",
      10,
      4_200_000,
      42_000_000,
      4_620_000,
      46_620_000,
      "Mandiri 140-0091283 a.n. CV Karya Mandiri",
      "touchless_approved",
      "2026-12-10T06:50:00.000Z"
    ).lastInsertRowid
  );

  const inv3 = Number(
    insertInv.run(
      "INV-2026-0889",
      "010.004-26.88191520",
      1,
      po3,
      c4,
      b3,
      v4,
      "Logistics Batch Q4",
      1,
      88_000_050,
      88_000_050,
      9_680_005,
      97_680_055,
      "BNI 009-4419022 a.n. PT Sinar Logistik",
      "touchless_approved",
      "2026-12-10T04:20:00.000Z"
    ).lastInsertRowid
  );

  const inv4 = Number(
    insertInv.run(
      "INV-2026-0892",
      "010.004-26.88192410",
      1,
      po4,
      c3,
      b4,
      v3,
      "Office Consumables Bundle",
      120,
      250_000,
      30_000_000,
      3_300_000,
      33_300_000,
      "BCA 551-9901283 a.n. PT Global Supply",
      "hitl_review",
      "2026-12-10T08:15:00.000Z"
    ).lastInsertRowid
  );

  const inv5 = Number(
    insertInv.run(
      "INV-2026-0893",
      "010.004-26.88192011",
      1,
      po1,
      c1,
      b1,
      v1,
      "Laptop Tipe X",
      10,
      15_500_000,
      155_000_000,
      17_050_000,
      172_050_000,
      "BCA 204-8891021 a.n. PT Nusantara Tech",
      "hitl_review",
      "2026-12-10T08:40:00.000Z"
    ).lastInsertRowid
  );

  // 7. Matching Results (5)
  const insertMatch = db.prepare(`
    INSERT INTO matching_results (
      invoice_id, contract_id, po_id, bast_id, overall_status,
      price_variance_amount, price_variance_pct, qty_variance, tax_valid,
      duplicate_detected, tolerance_pct, tolerance_idr, xai_reason,
      citation_ref, highlights_json, decision_by, decision_action,
      decision_note, decided_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertMatch.run(
    inv1,
    c1,
    po1,
    b1,
    "hitl_review",
    7_000_000,
    4.73,
    0,
    1,
    0,
    0.1,
    100,
    "Faktur ditahan karena harga satuan Laptop Tipe X tercantum Rp 15.500.000, sedangkan pada Kontrak No. 042 harga yang disepakati adalah Rp 14.800.000 (selisih +Rp 700.000/unit atau +4.73%, melebihi toleransi 0.5%).",
    "Kontrak No. 042 Pasal 3.2 (Hal. 4) ↔ INV-2026-0891 Baris #1",
    JSON.stringify({
      contractBox: {
        label: "Kontrak No. 042 — Lampiran Harga (Hal. 4)",
        highlight: "Laptop Tipe X — Harga Satuan: Rp 14.800.000 (Net)",
        status: "valid",
      },
      invoiceBox: {
        label: "Invoice INV-2026-0891 & e-Faktur (Hal. 1)",
        highlight: "Laptop Tipe X (10 unit) — Harga Satuan: Rp 15.500.000",
        status: "anomaly",
      },
    }),
    null,
    null,
    null,
    null,
    "2026-12-10T07:12:08.000Z"
  );

  insertMatch.run(
    inv2,
    c2,
    po2,
    b2,
    "touchless_approved",
    0,
    0,
    0,
    1,
    0,
    0.1,
    100,
    "4-Way Match lolos 100%: harga satuan Rp 4.200.000, kuantitas 10 unit pada PO-2026-0399 & BAST-2026-0113, serta e-Faktur DJP tervalidasi.",
    "Kontrak No. 038 ↔ PO-2026-0399 ↔ BAST-2026-0113 ↔ INV-2026-0890",
    JSON.stringify({}),
    "DocuVerify Auto-Orchestrator",
    "touchless_approve",
    "Lolos otomatis dalam 4.2 detik",
    "2026-12-10T06:50:05.000Z",
    "2026-12-10T06:50:05.000Z"
  );

  insertMatch.run(
    inv3,
    c4,
    po3,
    b3,
    "touchless_approved",
    50,
    0.00006,
    0,
    1,
    0,
    0.1,
    100,
    "Selisih pembulatan Rp 50 berada di bawah ambang toleransi dinamis (Rp 100 / 0.1%). Dokumen disetujui otomatis untuk jadwal pembayaran ERP.",
    "Kontrak No. 051 ↔ PO-2026-0412 ↔ BAST-2026-0114 ↔ INV-2026-0889",
    JSON.stringify({}),
    "DocuVerify Auto-Orchestrator",
    "touchless_approve",
    "Rounding tolerance applied (Rp 50 <= Rp 100)",
    "2026-12-10T04:20:06.000Z",
    "2026-12-10T04:20:06.000Z"
  );

  insertMatch.run(
    inv4,
    c3,
    po4,
    b4,
    "hitl_review",
    5_000_000,
    20.0,
    20,
    1,
    0,
    0.1,
    100,
    "Faktur menagih 120 paket Office Consumables Bundle (Rp 30.000.000), sedangkan BAST-2026-0115 mencatat hanya 100 paket yang diterima (+20 unit belum diterima).",
    "BAST-2026-0115 (100 unit) ↔ INV-2026-0892 (120 unit)",
    JSON.stringify({
      contractBox: {
        label: "BAST-2026-0115 — Berita Acara Serah Terima",
        highlight: "Kuantitas Diterima: 100 paket (20 paket masih backorder)",
        status: "valid",
      },
      invoiceBox: {
        label: "Invoice INV-2026-0892",
        highlight: "Kuantitas Ditagih: 120 paket (Selisih +20 unit / Rp 5.000.000)",
        status: "anomaly",
      },
    }),
    null,
    null,
    null,
    null,
    "2026-12-10T08:15:07.000Z"
  );

  insertMatch.run(
    inv5,
    c1,
    po1,
    b1,
    "hitl_review",
    155_000_000,
    100.0,
    0,
    1,
    1,
    0.1,
    100,
    "Duplikasi faktur terdeteksi: nomor e-Faktur 010.004-26.88192011 dan PO-2026-0398 identik dengan INV-2026-0891. Pembayaran diblokir otomatis untuk mencegah double payment.",
    "e-Faktur 010.004-26.88192011 ↔ INV-2026-0891 & INV-2026-0893",
    JSON.stringify({
      contractBox: {
        label: "Faktur Sebelumnya: INV-2026-0891",
        highlight: "e-Faktur 010.004-26.88192011 • PO-2026-0398 • Rp 155.000.000",
        status: "valid",
      },
      invoiceBox: {
        label: "Faktur Duplikat: INV-2026-0893",
        highlight: "Nomor e-Faktur & PO Identik — Potensi Kebocoran Rp 155.000.000",
        status: "anomaly",
      },
    }),
    null,
    null,
    null,
    null,
    "2026-12-10T08:40:04.000Z"
  );

  // 8. Immutable Audit Trail Entries
  appendAuditLog(db, {
    entityType: "invoice",
    entityId: "INV-2026-0889",
    action: "TOUCHLESS_APPROVED",
    actorName: "DocuVerify 4-Way Agent",
    actorRole: "Autonomous Orchestrator",
    actorType: "ai_agent",
    details: { varianceIdr: 50, toleranceIdr: 100, elapsedSec: 6.1 },
    createdAt: "2026-12-10T04:20:06.000Z",
  });

  appendAuditLog(db, {
    entityType: "invoice",
    entityId: "INV-2026-0890",
    action: "TOUCHLESS_APPROVED",
    actorName: "DocuVerify 4-Way Agent",
    actorRole: "Autonomous Orchestrator",
    actorType: "ai_agent",
    details: { varianceIdr: 0, efakturValid: true, elapsedSec: 4.2 },
    createdAt: "2026-12-10T06:50:05.000Z",
  });

  appendAuditLog(db, {
    entityType: "invoice",
    entityId: "INV-2026-0891",
    action: "ESCALATED_TO_HITL",
    actorName: "DocuVerify 4-Way Agent",
    actorRole: "Autonomous Orchestrator",
    actorType: "ai_agent",
    details: {
      reason: "Price variance +4.73% (+Rp 700.000/unit) vs Kontrak No. 042",
      citation: "Kontrak No. 042 Pasal 3.2",
    },
    createdAt: "2026-12-10T07:12:08.000Z",
  });

  appendAuditLog(db, {
    entityType: "contract",
    entityId: "MSA-2026-019",
    action: "CONTRACT_REDLINE_FLAGGED",
    actorName: "DocuVerify Legal Agent",
    actorRole: "Contract Intelligence",
    actorType: "ai_agent",
    details: { riskScore: 78, riskLevel: "high", deviations: 2 },
    createdAt: "2026-12-10T07:45:00.000Z",
  });

  appendAuditLog(db, {
    entityType: "invoice",
    entityId: "INV-2026-0892",
    action: "ESCALATED_TO_HITL",
    actorName: "DocuVerify 4-Way Agent",
    actorRole: "Autonomous Orchestrator",
    actorType: "ai_agent",
    details: { reason: "Quantity billed 120 > BAST received 100 (+20 units)" },
    createdAt: "2026-12-10T08:15:07.000Z",
  });

  appendAuditLog(db, {
    entityType: "invoice",
    entityId: "INV-2026-0893",
    action: "DUPLICATE_BLOCKED",
    actorName: "DocuVerify 4-Way Agent",
    actorRole: "Autonomous Orchestrator",
    actorType: "ai_agent",
    details: {
      duplicateOf: "INV-2026-0891",
      efaktur: "010.004-26.88192011",
      preventedLeakageIdr: 155_000_000,
    },
    createdAt: "2026-12-10T08:40:04.000Z",
  });

  return getCounts(db);
}

function getCounts(db: DatabaseSync): SeedSummary {
  const count = (table: string) =>
    (db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
      count: number;
    }).count;

  return {
    vendors: count("vendors"),
    contracts: count("contracts"),
    purchaseOrders: count("purchase_orders"),
    goodsReceipts: count("goods_receipts"),
    invoices: count("invoices"),
    matchingResults: count("matching_results"),
    auditLogs: count("audit_logs"),
  };
}

// Execute when run via CLI (`npm run db:seed`)
const isCliExecution = process.argv[1]?.includes("seed.ts");
if (isCliExecution) {
  const db = getDb();
  const summary = seedDatabase(db, { reset: true });
  console.log("DocuVerify AI SQLite seeded successfully:", JSON.stringify(summary));
}
