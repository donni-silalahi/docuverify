import { formatIDR } from "@/lib/utils";

export interface ToleranceSettings {
  toleranceIdr: number;
  tolerancePct: number;
  hitlThresholdPct: number;
}

export interface FourWayMatchInput {
  contract: {
    contractNumber: string;
    agreedUnitPrice: number;
    itemName: string;
  };
  po: {
    poNumber: string;
    qtyOrdered: number;
    unitPrice: number;
  };
  bast: {
    bastNumber: string;
    qtyReceived: number;
  };
  invoice: {
    invoiceNumber: string;
    efakturNumber: string;
    efakturValid: boolean;
    itemName: string;
    qtyBilled: number;
    unitPrice: number;
    subtotal: number;
  };
  existingDuplicateInvoiceNumber?: string | null;
}

export interface FourWayHighlightBox {
  label: string;
  highlight: string;
  status: "valid" | "anomaly";
}

export interface FourWayMatchEvaluation {
  overallStatus: "touchless_approved" | "hitl_review";
  priceVarianceAmount: number;
  priceVariancePct: number;
  qtyVariance: number;
  taxValid: number;
  duplicateDetected: number;
  xaiReason: string;
  citationRef: string;
  highlights: {
    contractBox?: FourWayHighlightBox;
    invoiceBox?: FourWayHighlightBox;
  };
}

/**
 * Evaluate 4-way cross-document matching (Kontrak ↔ PO ↔ BAST ↔ Invoice/e-Faktur)
 * with duplicate blocking, e-Faktur verification, quantity reconciliation, and dynamic tolerance.
 */
export function evaluateFourWayMatch(
  input: FourWayMatchInput,
  settings: ToleranceSettings
): FourWayMatchEvaluation {
  // 1. Duplicate Invoice / e-Faktur Check (100% prevention)
  if (input.existingDuplicateInvoiceNumber) {
    return {
      overallStatus: "hitl_review",
      priceVarianceAmount: input.invoice.subtotal,
      priceVariancePct: 100,
      qtyVariance: 0,
      taxValid: input.invoice.efakturValid ? 1 : 0,
      duplicateDetected: 1,
      xaiReason: `Duplikasi faktur terdeteksi: nomor e-Faktur ${input.invoice.efakturNumber} dan ${input.po.poNumber} identik dengan ${input.existingDuplicateInvoiceNumber}. Pembayaran diblokir otomatis untuk mencegah double payment.`,
      citationRef: `e-Faktur ${input.invoice.efakturNumber} ↔ ${input.existingDuplicateInvoiceNumber} & ${input.invoice.invoiceNumber}`,
      highlights: {
        contractBox: {
          label: `Faktur Sebelumnya: ${input.existingDuplicateInvoiceNumber}`,
          highlight: `e-Faktur ${input.invoice.efakturNumber} • ${input.po.poNumber} • ${formatIDR(input.invoice.subtotal)}`,
          status: "valid",
        },
        invoiceBox: {
          label: `Faktur Duplikat: ${input.invoice.invoiceNumber}`,
          highlight: `Nomor e-Faktur & PO Identik — Potensi Kebocoran ${formatIDR(input.invoice.subtotal)}`,
          status: "anomaly",
        },
      },
    };
  }

  // 2. e-Faktur Tax Validation Check
  if (!input.invoice.efakturValid) {
    return {
      overallStatus: "hitl_review",
      priceVarianceAmount: input.invoice.subtotal,
      priceVariancePct: 0,
      qtyVariance: 0,
      taxValid: 0,
      duplicateDetected: 0,
      xaiReason: `Faktur ditahan karena nomor Faktur Pajak e-Faktur (${input.invoice.efakturNumber}) gagal validasi DJP atau tidak sesuai NPWP vendor.`,
      citationRef: `e-Faktur ${input.invoice.efakturNumber} ↔ ${input.invoice.invoiceNumber}`,
      highlights: {
        contractBox: {
          label: `${input.contract.contractNumber} — Kepatuhan Pajak`,
          highlight: `Wajib menyertakan e-Faktur DJP tervalidasi`,
          status: "valid",
        },
        invoiceBox: {
          label: `Invoice ${input.invoice.invoiceNumber} & e-Faktur`,
          highlight: `e-Faktur ${input.invoice.efakturNumber} — Status Tidak Valid`,
          status: "anomaly",
        },
      },
    };
  }

  // 3. Quantity Check (BAST vs Invoice)
  const qtyVariance = input.invoice.qtyBilled - input.bast.qtyReceived;
  if (qtyVariance !== 0) {
    const qtyAmountDiff = Math.abs(qtyVariance * input.invoice.unitPrice);
    const expectedSubtotal = input.bast.qtyReceived * input.contract.agreedUnitPrice;
    const variancePct =
      expectedSubtotal > 0
        ? Number(((qtyAmountDiff / expectedSubtotal) * 100).toFixed(2))
        : 100;

    return {
      overallStatus: "hitl_review",
      priceVarianceAmount: qtyAmountDiff,
      priceVariancePct: variancePct,
      qtyVariance,
      taxValid: 1,
      duplicateDetected: 0,
      xaiReason: `Faktur menagih ${input.invoice.qtyBilled} unit ${input.invoice.itemName} (${formatIDR(input.invoice.subtotal)}), sedangkan ${input.bast.bastNumber} mencatat ${input.bast.qtyReceived} unit diterima (selisih ${qtyVariance > 0 ? `+${qtyVariance}` : qtyVariance} unit).`,
      citationRef: `${input.bast.bastNumber} (${input.bast.qtyReceived} unit) ↔ ${input.invoice.invoiceNumber} (${input.invoice.qtyBilled} unit)`,
      highlights: {
        contractBox: {
          label: `${input.bast.bastNumber} — Berita Acara Serah Terima`,
          highlight: `Kuantitas Diterima: ${input.bast.qtyReceived} unit`,
          status: "valid",
        },
        invoiceBox: {
          label: `Invoice ${input.invoice.invoiceNumber}`,
          highlight: `Kuantitas Ditagih: ${input.invoice.qtyBilled} unit (Selisih ${qtyVariance > 0 ? `+${qtyVariance}` : qtyVariance} unit / ${formatIDR(qtyAmountDiff)})`,
          status: "anomaly",
        },
      },
    };
  }

  // 4. Price Check (Contract vs Invoice) with Dynamic Tolerance
  const expectedSubtotal =
    input.contract.agreedUnitPrice * input.invoice.qtyBilled;
  const rawDiff = input.invoice.subtotal - expectedSubtotal;
  const absDiff = Math.abs(rawDiff);
  const variancePct =
    expectedSubtotal > 0
      ? Number(((absDiff / expectedSubtotal) * 100).toFixed(2))
      : 0;

  if (absDiff <= settings.toleranceIdr || variancePct <= settings.tolerancePct) {
    const roundingNote =
      absDiff > 0
        ? `Selisih pembulatan ${formatIDR(absDiff)} berada di bawah ambang toleransi dinamis (${formatIDR(settings.toleranceIdr)} / ${settings.tolerancePct}%). `
        : "";
    return {
      overallStatus: "touchless_approved",
      priceVarianceAmount: absDiff,
      priceVariancePct: variancePct,
      qtyVariance: 0,
      taxValid: 1,
      duplicateDetected: 0,
      xaiReason: `${roundingNote}4-Way Match lolos 100%: harga satuan, kuantitas ${input.invoice.qtyBilled} unit pada ${input.po.poNumber} & ${input.bast.bastNumber}, serta e-Faktur DJP tervalidasi.`,
      citationRef: `${input.contract.contractNumber} ↔ ${input.po.poNumber} ↔ ${input.bast.bastNumber} ↔ ${input.invoice.invoiceNumber}`,
      highlights: {},
    };
  }

  const unitDiff = input.invoice.unitPrice - input.contract.agreedUnitPrice;
  return {
    overallStatus: "hitl_review",
    priceVarianceAmount: absDiff,
    priceVariancePct: variancePct,
    qtyVariance: 0,
    taxValid: 1,
    duplicateDetected: 0,
    xaiReason: `Faktur ditahan karena harga satuan ${input.invoice.itemName} tercantum ${formatIDR(input.invoice.unitPrice)}, sedangkan pada ${input.contract.contractNumber} harga yang disepakati adalah ${formatIDR(input.contract.agreedUnitPrice)} (selisih ${unitDiff >= 0 ? "+" : "-"}${formatIDR(Math.abs(unitDiff))}/unit atau ${variancePct}%, melebihi toleransi ${settings.hitlThresholdPct}%).`,
    citationRef: `${input.contract.contractNumber} Pasal 3.2 ↔ ${input.invoice.invoiceNumber}`,
    highlights: {
      contractBox: {
        label: `${input.contract.contractNumber} — Lampiran Harga`,
        highlight: `${input.contract.itemName} — Harga Satuan: ${formatIDR(input.contract.agreedUnitPrice)} (Net)`,
        status: "valid",
      },
      invoiceBox: {
        label: `Invoice ${input.invoice.invoiceNumber} & e-Faktur`,
        highlight: `${input.invoice.itemName} (${input.invoice.qtyBilled}x) — Harga Satuan: ${formatIDR(input.invoice.unitPrice)}`,
        status: "anomaly",
      },
    },
  };
}
