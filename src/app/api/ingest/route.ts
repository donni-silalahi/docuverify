import { NextResponse } from "next/server";
import { appendAuditLog, getDb } from "@/db";
import { seedDatabase } from "@/db/seed";
import { extractInvoiceDocument } from "@/lib/ai-engine";
import { evaluateFourWayMatch } from "@/lib/matching-engine";

interface PoContextRow {
  po_id: number;
  po_number: string;
  po_qty_ordered: number;
  po_unit_price: number;
  contract_id: number;
  contract_number: string;
  agreed_unit_price: number;
  contract_item_name: string;
  vendor_id: number;
  vendor_name: string;
  bast_id: number;
  bast_number: string;
  qty_received: number;
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    seedDatabase(db);

    let fileName = "uploaded-invoice.pdf";
    let mimeType = "application/pdf";
    let base64Data: string | undefined;
    let rawText: string | undefined;
    let preset: string | undefined;
    let poNumber: string | undefined;

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const fileEntry = formData.get("file");
      if (fileEntry instanceof File) {
        fileName = fileEntry.name || fileName;
        mimeType = fileEntry.type || mimeType;
        if (fileEntry.size > 0 && fileEntry.size <= 4 * 1024 * 1024) {
          const buf = Buffer.from(await fileEntry.arrayBuffer());
          base64Data = buf.toString("base64");
        }
      }
      const p = formData.get("preset");
      const po = formData.get("poNumber");
      const txt = formData.get("rawText");
      if (typeof p === "string" && p.trim()) preset = p.trim();
      if (typeof po === "string" && po.trim()) poNumber = po.trim();
      if (typeof txt === "string" && txt.trim()) rawText = txt.trim();
    } else {
      const json = (await request.json()) as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        rawText?: string;
        preset?: string;
        poNumber?: string;
      };
      if (json.fileName) fileName = json.fileName;
      if (json.mimeType) mimeType = json.mimeType;
      base64Data = json.base64Data;
      rawText = json.rawText;
      preset = json.preset;
      poNumber = json.poNumber;
    }

    const extraction = await extractInvoiceDocument({
      fileName,
      mimeType,
      base64Data,
      rawText,
      preset,
      poNumber,
    });

    const { extracted } = extraction;

    // Resolve PO -> Contract -> BAST -> Vendor (fallback to PO-2026-0398 if unknown)
    const poRow =
      (db
        .prepare(
          `
        SELECT
          po.id AS po_id,
          po.po_number,
          po.qty_ordered AS po_qty_ordered,
          po.unit_price AS po_unit_price,
          c.id AS contract_id,
          c.contract_number,
          c.agreed_unit_price,
          c.item_name AS contract_item_name,
          v.id AS vendor_id,
          v.name AS vendor_name,
          gr.id AS bast_id,
          gr.bast_number,
          gr.qty_received
        FROM purchase_orders po
        JOIN contracts c ON c.id = po.contract_id
        JOIN vendors v ON v.id = po.vendor_id
        JOIN goods_receipts gr ON gr.po_id = po.id
        WHERE po.po_number = ?
        LIMIT 1
      `
        )
        .get(extracted.poNumber) as unknown as PoContextRow | undefined) ??
      (db
        .prepare(
          `
        SELECT
          po.id AS po_id,
          po.po_number,
          po.qty_ordered AS po_qty_ordered,
          po.unit_price AS po_unit_price,
          c.id AS contract_id,
          c.contract_number,
          c.agreed_unit_price,
          c.item_name AS contract_item_name,
          v.id AS vendor_id,
          v.name AS vendor_name,
          gr.id AS bast_id,
          gr.bast_number,
          gr.qty_received
        FROM purchase_orders po
        JOIN contracts c ON c.id = po.contract_id
        JOIN vendors v ON v.id = po.vendor_id
        JOIN goods_receipts gr ON gr.po_id = po.id
        ORDER BY po.id ASC
        LIMIT 1
      `
        )
        .get() as unknown as PoContextRow | undefined);

    if (!poRow) {
      return NextResponse.json(
        { ok: false, message: "No reference Purchase Order found in database" },
        { status: 400 }
      );
    }

    // Ensure unique invoice_number
    let finalInvoiceNumber = extracted.invoiceNumber;
    const existingInv = db
      .prepare("SELECT id FROM invoices WHERE invoice_number = ?")
      .get(finalInvoiceNumber) as { id: number } | undefined;
    if (existingInv) {
      finalInvoiceNumber = `${finalInvoiceNumber}-${String(Date.now()).slice(-3)}`;
    }

    // Check duplicate e-Faktur against existing invoices
    const duplicateInv = db
      .prepare(
        "SELECT invoice_number FROM invoices WHERE efaktur_number = ? AND invoice_number != ? LIMIT 1"
      )
      .get(extracted.efakturNumber, finalInvoiceNumber) as
      | { invoice_number: string }
      | undefined;

    // Load tolerance settings
    const settingsRows = db
      .prepare("SELECT key, value FROM app_settings")
      .all() as unknown as { key: string; value: string }[];
    const settingsMap = Object.fromEntries(
      settingsRows.map((r) => [r.key, r.value])
    );

    const tolerance = {
      toleranceIdr: Number(settingsMap.tolerance_idr ?? 100),
      tolerancePct: Number(settingsMap.tolerance_pct ?? 0.1),
      hitlThresholdPct: Number(settingsMap.hitl_threshold_pct ?? 0.5),
    };

    const subtotal = extracted.qtyBilled * extracted.unitPrice;
    const ppnAmount = Math.round(subtotal * 0.11);
    const totalAmount = subtotal + ppnAmount;

    const evaluation = evaluateFourWayMatch(
      {
        contract: {
          contractNumber: poRow.contract_number,
          agreedUnitPrice: poRow.agreed_unit_price,
          itemName: poRow.contract_item_name,
        },
        po: {
          poNumber: poRow.po_number,
          qtyOrdered: poRow.po_qty_ordered,
          unitPrice: poRow.po_unit_price,
        },
        bast: {
          bastNumber: poRow.bast_number,
          qtyReceived: poRow.qty_received,
        },
        invoice: {
          invoiceNumber: finalInvoiceNumber,
          efakturNumber: extracted.efakturNumber,
          efakturValid: extracted.efakturValid,
          itemName: extracted.itemName,
          qtyBilled: extracted.qtyBilled,
          unitPrice: extracted.unitPrice,
          subtotal,
        },
        existingDuplicateInvoiceNumber: duplicateInv?.invoice_number ?? null,
      },
      tolerance
    );

    const now = new Date().toISOString();

    const invoiceInsert = db
      .prepare(
        `
      INSERT INTO invoices (
        invoice_number, efaktur_number, efaktur_valid, po_id, contract_id,
        bast_id, vendor_id, item_name, qty_billed, unit_price, subtotal,
        ppn_amount, total_amount, bank_account, status, uploaded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        finalInvoiceNumber,
        extracted.efakturNumber,
        extracted.efakturValid ? 1 : 0,
        poRow.po_id,
        poRow.contract_id,
        poRow.bast_id,
        poRow.vendor_id,
        extracted.itemName,
        extracted.qtyBilled,
        extracted.unitPrice,
        subtotal,
        ppnAmount,
        totalAmount,
        extracted.bankAccount,
        evaluation.overallStatus,
        now
      );

    const invoiceId = Number(invoiceInsert.lastInsertRowid);

    const matchInsert = db
      .prepare(
        `
      INSERT INTO matching_results (
        invoice_id, contract_id, po_id, bast_id, overall_status,
        price_variance_amount, price_variance_pct, qty_variance, tax_valid,
        duplicate_detected, tolerance_pct, tolerance_idr, xai_reason,
        citation_ref, highlights_json, decision_by, decision_action,
        decision_note, decided_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        invoiceId,
        poRow.contract_id,
        poRow.po_id,
        poRow.bast_id,
        evaluation.overallStatus,
        evaluation.priceVarianceAmount,
        evaluation.priceVariancePct,
        evaluation.qtyVariance,
        evaluation.taxValid,
        evaluation.duplicateDetected,
        tolerance.tolerancePct,
        tolerance.toleranceIdr,
        evaluation.xaiReason,
        evaluation.citationRef,
        JSON.stringify(evaluation.highlights),
        evaluation.overallStatus === "touchless_approved"
          ? "DocuVerify 4-Way Agent"
          : null,
        evaluation.overallStatus === "touchless_approved"
          ? "touchless_approve"
          : null,
        evaluation.overallStatus === "touchless_approved"
          ? `Mode ${extraction.mode} • Confidence ${extraction.confidencePct}%`
          : null,
        evaluation.overallStatus === "touchless_approved" ? now : null,
        now
      );

    const matchingId = Number(matchInsert.lastInsertRowid);

    const auditAction =
      evaluation.duplicateDetected === 1
        ? "DUPLICATE_BLOCKED"
        : evaluation.overallStatus === "touchless_approved"
          ? "TOUCHLESS_APPROVED"
          : "ESCALATED_TO_HITL";

    const auditLog = appendAuditLog(db, {
      entityType: "invoice",
      entityId: finalInvoiceNumber,
      action: auditAction,
      actorName: "DocuVerify IDP & 4-Way Agent",
      actorRole: "Autonomous Orchestrator",
      actorType: "ai_agent",
      details: {
        fileName,
        aiMode: extraction.mode,
        confidencePct: extraction.confidencePct,
        poNumber: poRow.po_number,
        varianceIdr: evaluation.priceVarianceAmount,
        variancePct: evaluation.priceVariancePct,
        duplicateDetected: evaluation.duplicateDetected === 1,
      },
      createdAt: now,
    });

    return NextResponse.json({
      ok: true,
      mode: extraction.mode,
      confidencePct: extraction.confidencePct,
      extracted: {
        ...extracted,
        invoiceNumber: finalInvoiceNumber,
      },
      matchingId,
      invoiceNumber: finalInvoiceNumber,
      vendorName: poRow.vendor_name,
      overallStatus: evaluation.overallStatus,
      xaiReason: evaluation.xaiReason,
      auditLog,
    });
  } catch (error) {
    console.error("Failed to ingest document:", error);
    return NextResponse.json(
      { ok: false, message: "Failed to ingest and match document" },
      { status: 500 }
    );
  }
}
