import assert from "node:assert/strict";
import { evaluateFourWayMatch, type ToleranceSettings } from "../src/lib/matching-engine";

const DEFAULT_TOLERANCE: ToleranceSettings = {
  toleranceIdr: 100,
  tolerancePct: 0.1,
  hitlThresholdPct: 0.5,
};

function runUnitTests() {
  // 1. Exact match -> touchless_approved
  const exact = evaluateFourWayMatch(
    {
      contract: {
        contractNumber: "Kontrak No. 038",
        agreedUnitPrice: 4_200_000,
        itemName: "Workstation Ergonomic Set",
      },
      po: { poNumber: "PO-2026-0399", qtyOrdered: 10, unitPrice: 4_200_000 },
      bast: { bastNumber: "BAST-2026-0113", qtyReceived: 10 },
      invoice: {
        invoiceNumber: "INV-TEST-001",
        efakturNumber: "010.004-26.11111111",
        efakturValid: true,
        itemName: "Workstation Ergonomic Set",
        qtyBilled: 10,
        unitPrice: 4_200_000,
        subtotal: 42_000_000,
      },
    },
    DEFAULT_TOLERANCE
  );
  assert.equal(exact.overallStatus, "touchless_approved");
  assert.equal(exact.priceVarianceAmount, 0);

  // 2. Rounding diff Rp 50 within Rp 100 tolerance -> touchless_approved
  const rounding = evaluateFourWayMatch(
    {
      contract: {
        contractNumber: "Kontrak No. 051",
        agreedUnitPrice: 88_000_000,
        itemName: "Logistics Batch Q4",
      },
      po: { poNumber: "PO-2026-0412", qtyOrdered: 1, unitPrice: 88_000_000 },
      bast: { bastNumber: "BAST-2026-0114", qtyReceived: 1 },
      invoice: {
        invoiceNumber: "INV-TEST-002",
        efakturNumber: "010.004-26.22222222",
        efakturValid: true,
        itemName: "Logistics Batch Q4",
        qtyBilled: 1,
        unitPrice: 88_000_050,
        subtotal: 88_000_050,
      },
    },
    DEFAULT_TOLERANCE
  );
  assert.equal(rounding.overallStatus, "touchless_approved");
  assert.equal(rounding.priceVarianceAmount, 50);

  // 3. Price mismatch Laptop Tipe X Rp 15.5M vs Rp 14.8M (+4.73%) -> hitl_review
  const priceMismatch = evaluateFourWayMatch(
    {
      contract: {
        contractNumber: "Kontrak No. 042",
        agreedUnitPrice: 14_800_000,
        itemName: "Laptop Tipe X",
      },
      po: { poNumber: "PO-2026-0398", qtyOrdered: 10, unitPrice: 14_800_000 },
      bast: { bastNumber: "BAST-2026-0112", qtyReceived: 10 },
      invoice: {
        invoiceNumber: "INV-TEST-003",
        efakturNumber: "010.004-26.33333333",
        efakturValid: true,
        itemName: "Laptop Tipe X",
        qtyBilled: 10,
        unitPrice: 15_500_000,
        subtotal: 155_000_000,
      },
    },
    DEFAULT_TOLERANCE
  );
  assert.equal(priceMismatch.overallStatus, "hitl_review");
  assert.equal(priceMismatch.priceVariancePct, 4.73);
  assert.ok(priceMismatch.xaiReason.includes("Kontrak No. 042"));

  // 4. Quantity mismatch 120 billed vs 100 received -> hitl_review
  const qtyMismatch = evaluateFourWayMatch(
    {
      contract: {
        contractNumber: "MSA-2026-019",
        agreedUnitPrice: 250_000,
        itemName: "Office Consumables Bundle",
      },
      po: { poNumber: "PO-2026-0415", qtyOrdered: 100, unitPrice: 250_000 },
      bast: { bastNumber: "BAST-2026-0115", qtyReceived: 100 },
      invoice: {
        invoiceNumber: "INV-TEST-004",
        efakturNumber: "010.004-26.44444444",
        efakturValid: true,
        itemName: "Office Consumables Bundle",
        qtyBilled: 120,
        unitPrice: 250_000,
        subtotal: 30_000_000,
      },
    },
    DEFAULT_TOLERANCE
  );
  assert.equal(qtyMismatch.overallStatus, "hitl_review");
  assert.equal(qtyMismatch.qtyVariance, 20);

  // 5. Invalid e-Faktur -> hitl_review & taxValid === 0
  const invalidTax = evaluateFourWayMatch(
    {
      contract: {
        contractNumber: "Kontrak No. 038",
        agreedUnitPrice: 4_200_000,
        itemName: "Workstation Ergonomic Set",
      },
      po: { poNumber: "PO-2026-0399", qtyOrdered: 10, unitPrice: 4_200_000 },
      bast: { bastNumber: "BAST-2026-0113", qtyReceived: 10 },
      invoice: {
        invoiceNumber: "INV-TEST-005",
        efakturNumber: "010.004-26.55555555",
        efakturValid: false,
        itemName: "Workstation Ergonomic Set",
        qtyBilled: 10,
        unitPrice: 4_200_000,
        subtotal: 42_000_000,
      },
    },
    DEFAULT_TOLERANCE
  );
  assert.equal(invalidTax.overallStatus, "hitl_review");
  assert.equal(invalidTax.taxValid, 0);

  // 6. Duplicate e-Faktur -> hitl_review & duplicateDetected === 1
  const duplicate = evaluateFourWayMatch(
    {
      contract: {
        contractNumber: "Kontrak No. 042",
        agreedUnitPrice: 14_800_000,
        itemName: "Laptop Tipe X",
      },
      po: { poNumber: "PO-2026-0398", qtyOrdered: 10, unitPrice: 14_800_000 },
      bast: { bastNumber: "BAST-2026-0112", qtyReceived: 10 },
      invoice: {
        invoiceNumber: "INV-TEST-006",
        efakturNumber: "010.004-26.88192011",
        efakturValid: true,
        itemName: "Laptop Tipe X",
        qtyBilled: 10,
        unitPrice: 15_500_000,
        subtotal: 155_000_000,
      },
      existingDuplicateInvoiceNumber: "INV-2026-0891",
    },
    DEFAULT_TOLERANCE
  );
  assert.equal(duplicate.overallStatus, "hitl_review");
  assert.equal(duplicate.duplicateDetected, 1);

  console.log("PASS [Part A]: All 6 evaluateFourWayMatch unit assertions passed.");
}

async function runLiveHttpTests(baseUrl: string) {
  // 1. All 6 UI pages + /api/overview return HTTP 200
  const routes = [
    "/",
    "/matching",
    "/hitl",
    "/contracts",
    "/vendors",
    "/audit",
    "/api/overview",
  ];
  for (const route of routes) {
    const res = await fetch(`${baseUrl}${route}`);
    assert.equal(res.status, 200, `Expected HTTP 200 for ${route}, got ${res.status}`);
  }
  console.log("PASS [Part B.1]: All 6 UI pages + /api/overview returned HTTP 200.");

  // 2. Dynamic tolerance persistence
  const tolPost = await fetch(`${baseUrl}/api/settings/tolerance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      toleranceIdr: 150,
      tolerancePct: 0.15,
      hitlThresholdPct: 0.5,
    }),
  });
  assert.equal(tolPost.status, 200);
  const tolGet = await fetch(`${baseUrl}/api/settings/tolerance`);
  assert.equal(tolGet.status, 200);
  const tolData = (await tolGet.json()) as {
    ok: boolean;
    settings: { toleranceIdr: number; tolerancePct: number };
  };
  assert.equal(tolData.settings.toleranceIdr, 150);
  assert.equal(tolData.settings.tolerancePct, 0.15);
  console.log("PASS [Part B.2]: Dynamic tolerance settings persisted and verified.");

  // 3. Ingest price_mismatch -> hitl_review
  const ingMismatch = await fetch(`${baseUrl}/api/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: "e2e-mismatch.pdf",
      preset: "price_mismatch",
    }),
  });
  assert.equal(ingMismatch.status, 200);
  const mismatchJson = (await ingMismatch.json()) as {
    ok: boolean;
    overallStatus: string;
    matchingId: number;
  };
  assert.equal(mismatchJson.overallStatus, "hitl_review");
  assert.ok(mismatchJson.matchingId > 0);
  console.log("PASS [Part B.3]: Ingested price_mismatch -> hitl_review.");

  // 4. HITL clarify_vendor
  const clarifyRes = await fetch(
    `${baseUrl}/api/hitl/${mismatchJson.matchingId}/decision`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "clarify_vendor",
        reviewerName: "Rina Wijaya",
        reviewerRole: "Procurement Ops",
        emailBody: "Mohon klarifikasi selisih harga unit.",
      }),
    }
  );
  assert.equal(clarifyRes.status, 200);
  const clarifyJson = (await clarifyRes.json()) as {
    ok: boolean;
    auditLog: { action: string };
  };
  assert.equal(clarifyJson.ok, true);
  assert.equal(clarifyJson.auditLog.action, "VENDOR_CLARIFICATION_SENT");
  console.log("PASS [Part B.4]: HITL clarify_vendor logged VENDOR_CLARIFICATION_SENT.");

  // 5. HITL approve_exception
  const approveRes = await fetch(
    `${baseUrl}/api/hitl/${mismatchJson.matchingId}/decision`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "approve_exception",
        reviewerName: "Budi Santoso",
        reviewerRole: "Finance & AP Manager",
        note: "Disetujui sesuai addendum harga Q4",
      }),
    }
  );
  assert.equal(approveRes.status, 200);
  const approveJson = (await approveRes.json()) as {
    ok: boolean;
    newStatus: string;
    auditLog: { action: string };
  };
  assert.equal(approveJson.newStatus, "approved_exception");
  assert.equal(approveJson.auditLog.action, "HITL_EXCEPTION_APPROVED");
  console.log("PASS [Part B.5]: HITL approve_exception -> approved_exception.");

  // 6. Ingest touchless_ok -> touchless_approved
  const ingOk = await fetch(`${baseUrl}/api/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: "e2e-touchless.pdf",
      preset: "touchless_ok",
    }),
  });
  assert.equal(ingOk.status, 200);
  const okJson = (await ingOk.json()) as { overallStatus: string };
  assert.equal(okJson.overallStatus, "touchless_approved");
  console.log("PASS [Part B.6]: Ingested touchless_ok -> touchless_approved.");

  // 7. Ingest duplicate_efaktur -> hitl_review & DUPLICATE_BLOCKED
  const ingDup = await fetch(`${baseUrl}/api/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: "e2e-duplicate.pdf",
      preset: "duplicate_efaktur",
    }),
  });
  assert.equal(ingDup.status, 200);
  const dupJson = (await ingDup.json()) as {
    overallStatus: string;
    auditLog: { action: string };
  };
  assert.equal(dupJson.overallStatus, "hitl_review");
  assert.equal(dupJson.auditLog.action, "DUPLICATE_BLOCKED");
  console.log("PASS [Part B.7]: Ingested duplicate_efaktur -> DUPLICATE_BLOCKED.");

  // 8. Analyze risky contract -> high -> accept_all -> low & approved
  const analyzeRes = await fetch(`${baseUrl}/api/contracts/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contractNumber: "MSA-E2E-777",
      vendorId: 1,
      title: "E2E Risky Contract",
      itemName: "Enterprise Cloud",
      agreedUnitPrice: 20_000_000,
      paymentTerms: "Net 30",
      draftText:
        "Kontrak diperpanjang otomatis selama 12 bulan tanpa pemberitahuan. Keterlambatan pembayaran dikenakan denda 0.5% per hari tanpa batas maksimal.",
    }),
  });
  assert.equal(analyzeRes.status, 200);
  const analyzeJson = (await analyzeRes.json()) as {
    contract: { id: number; risk_level: string };
  };
  assert.equal(analyzeJson.contract.risk_level, "high");

  const redlineRes = await fetch(
    `${baseUrl}/api/contracts/${analyzeJson.contract.id}/redline`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "accept_all", reviewerName: "Sari Dewi" }),
    }
  );
  assert.equal(redlineRes.status, 200);
  const redlineJson = (await redlineRes.json()) as {
    contract: { risk_level: string; status: string };
  };
  assert.equal(redlineJson.contract.risk_level, "low");
  assert.equal(redlineJson.contract.status, "approved");
  console.log("PASS [Part B.8]: Contract analyze (high) -> accept_all redline (low/approved).");

  // 9. Verify SHA-256 audit chain integrity on /audit
  const auditRes = await fetch(`${baseUrl}/audit`);
  assert.equal(auditRes.status, 200);
  const auditHtml = await auditRes.text();
  assert.ok(
    auditHtml.includes("Chain Integrity: Verified"),
    "Expected /audit to report Chain Integrity: Verified"
  );
  console.log("PASS [Part B.9]: /audit SHA-256 Chain Integrity Verified after all mutations.");
}

async function main() {
  runUnitTests();
  const baseUrl = process.env.BASE_URL?.trim();
  if (baseUrl) {
    await runLiveHttpTests(baseUrl);
  } else {
    console.log("INFO: BASE_URL not set; skipped live HTTP tests.");
  }
}

main().catch((err) => {
  console.error("E2E verification failed:", err);
  process.exit(1);
});

