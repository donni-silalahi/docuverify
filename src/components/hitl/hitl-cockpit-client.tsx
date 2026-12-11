"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mail,
  ShieldCheck,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { MatchingDetailRow } from "@/lib/queries";
import { cn, formatIDR } from "@/lib/utils";

interface HitlCockpitClientProps {
  records: MatchingDetailRow[];
  initialId?: number;
}

interface HighlightBox {
  label: string;
  highlight: string;
  status: string;
}

interface ParsedHighlights {
  contractBox?: HighlightBox;
  invoiceBox?: HighlightBox;
}

const REVIEWERS = [
  { name: "Rina Wijaya", role: "Procurement Ops" },
  { name: "Budi Santoso", role: "Finance & AP Manager" },
];

export function HitlCockpitClient({
  records,
  initialId,
}: HitlCockpitClientProps) {
  const router = useRouter();
  const [showDecided, setShowDecided] = useState(false);
  const [reviewerIdx, setReviewerIdx] = useState(0);
  const [decisionNote, setDecisionNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [clarifyOpen, setClarifyOpen] = useState(false);
  const [emailBody, setEmailBody] = useState("");
  const [feedback, setFeedback] = useState<{
    message: string;
    entryHash: string;
  } | null>(null);

  const visibleRecords = useMemo(() => {
    if (showDecided) return records;
    const pending = records.filter((r) => r.overall_status === "hitl_review");
    return pending.length > 0 ? pending : records;
  }, [records, showDecided]);

  const [selectedId, setSelectedId] = useState<number>(() => {
    if (initialId && records.some((r) => r.id === initialId)) {
      return initialId;
    }
    return visibleRecords[0]?.id ?? records[0]?.id ?? 0;
  });

  useEffect(() => {
    if (!visibleRecords.some((r) => r.id === selectedId) && visibleRecords[0]) {
      setSelectedId(visibleRecords[0].id);
    }
  }, [visibleRecords, selectedId]);

  const currentIdx = Math.max(
    0,
    visibleRecords.findIndex((r) => r.id === selectedId)
  );
  const active = visibleRecords[currentIdx] ?? visibleRecords[0];

  const highlights: ParsedHighlights = useMemo(() => {
    if (!active?.highlights_json) return {};
    try {
      return JSON.parse(active.highlights_json) as ParsedHighlights;
    } catch {
      return {};
    }
  }, [active]);

  function openClarifyModal() {
    if (!active) return;
    setEmailBody(
      `Yth. Tim Finance ${active.vendor_name},\n\nMohon klarifikasi terkait ${active.invoice_number} (${active.invoice_item_name}):\n${active.xai_reason}\n\nReferensi: ${active.citation_ref}.\nMohon konfirmasi atau kirimkan revisi faktur/nota kredit agar dapat kami proses untuk jadwal pembayaran.\n\nTerima kasih,\n${REVIEWERS[reviewerIdx].name}`
    );
    setClarifyOpen(true);
  }

  async function submitDecision(
    action: "approve_exception" | "reject" | "clarify_vendor",
    customEmailBody?: string
  ) {
    if (!active) return;
    setIsSubmitting(true);
    try {
      const reviewer = REVIEWERS[reviewerIdx];
      const res = await fetch(`/api/hitl/${active.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reviewerName: reviewer.name,
          reviewerRole: reviewer.role,
          note: decisionNote.trim() || undefined,
          emailBody: customEmailBody,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        auditLog?: { entry_hash: string; action: string };
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          message: json.message ?? "Gagal menyimpan keputusan.",
          entryHash: "",
        });
        return;
      }

      const actionLabel =
        action === "approve_exception"
          ? "Exception disetujui dan diteruskan ke jadwal pembayaran ERP"
          : action === "reject"
            ? "Faktur ditolak dan diblokir dari pembayaran"
            : "Email klarifikasi vendor terkirim & tercatat";

      setFeedback({
        message: `${active.invoice_number}: ${actionLabel}.`,
        entryHash: json.auditLog?.entry_hash ?? "",
      });
      setDecisionNote("");
      setClarifyOpen(false);
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!active) {
    return (
      <Card className="mx-auto max-w-[1200px] p-10 text-center">
        <p className="text-base font-semibold text-[#1C1917]">
          Semua Exception Telah Selesai Ditinjau
        </p>
        <p className="mt-1 text-xs text-[#78716C]">
          Tidak ada dokumen yang menunggu review HITL saat ini.
        </p>
      </Card>
    );
  }

  const leftTitle =
    highlights.contractBox?.label ??
    `${active.contract_number} — Lampiran Harga & Ketentuan`;
  const leftHighlight =
    highlights.contractBox?.highlight ??
    `${active.invoice_item_name} — Harga Disepakati: ${formatIDR(active.agreed_unit_price)}/unit • Diterima: ${active.qty_received} unit (${active.bast_number})`;

  const rightTitle =
    highlights.invoiceBox?.label ??
    `Invoice ${active.invoice_number} & e-Faktur`;
  const rightHighlight =
    highlights.invoiceBox?.highlight ??
    `${active.invoice_item_name} (${active.qty_billed}x) — ${formatIDR(active.invoice_unit_price)}/unit`;

  return (
    <div className="mx-auto max-w-[1200px] space-y-4">
      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium text-[#78716C]">
            Industry 5.0 Explainable AI • {active.invoice_number} •{" "}
            {active.vendor_name}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
              HITL Exception Cockpit
            </h1>
            <Badge
              variant={
                active.overall_status === "hitl_review"
                  ? "hitl"
                  : active.overall_status === "rejected"
                    ? "high_risk"
                    : "touchless"
              }
            >
              {active.overall_status === "hitl_review"
                ? `Exception #${currentIdx + 1} of ${visibleRecords.length}`
                : active.overall_status === "approved_exception"
                  ? "Approved Exception"
                  : active.overall_status === "rejected"
                    ? "Rejected"
                    : "Touchless Approved"}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDecided((prev) => !prev)}
            className={cn(
              "rounded-full border px-3.5 py-2 text-xs font-medium transition-colors",
              showDecided
                ? "border-[#1C1917] bg-[#1C1917] text-white"
                : "border-[#E7E5E0] bg-white text-[#44403C] hover:bg-[#F5F3EF]"
            )}
          >
            {showDecided ? "Showing All Docs" : "Pending Queue Only"}
          </button>

          <div className="inline-flex items-center gap-2 rounded-full border border-[#E7E5E0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44403C]">
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() =>
                setSelectedId(visibleRecords[currentIdx - 1]?.id ?? active.id)
              }
              className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 hover:bg-[#F5F3EF] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="text-[#1C1917]">
              {currentIdx + 1} / {visibleRecords.length}
            </span>
            <button
              type="button"
              disabled={currentIdx >= visibleRecords.length - 1}
              onClick={() =>
                setSelectedId(visibleRecords[currentIdx + 1]?.id ?? active.id)
              }
              className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 hover:bg-[#F5F3EF] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Feedback Banner */}
      {feedback && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-[#14532D]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
            <div>
              <p className="font-semibold">{feedback.message}</p>
              {feedback.entryHash && (
                <p className="font-mono text-[11px] text-[#15803D]">
                  SHA-256 Audit Hash: {feedback.entryHash.slice(0, 24)}...
                </p>
              )}
            </div>
          </div>
          <Link
            href="/audit"
            className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-[#15803D] border border-[#BBF7D0] hover:bg-[#DCFCE7]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Lihat Audit Trail
          </Link>
        </div>
      )}

      {/* Dark Espresso XAI Banner */}
      <div className="space-y-1.5 rounded-2xl bg-[#1C1917] p-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold tracking-wider text-[#EA580C]">
            EXPLAINABLE AI REASONING • CITATION-BACKED
          </p>
          <span className="rounded-full bg-[#292524] px-3 py-1 text-[11px] font-medium text-[#E7E5E0]">
            {active.citation_ref}
          </span>
        </div>
        <p className="text-[13px] font-medium leading-relaxed text-[#F5F3EF]">
          {active.xai_reason}
        </p>
      </div>

      {/* Side-by-Side Document Viewer */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left Reference Sheet */}
        <Card className="flex flex-col justify-between space-y-4 p-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#E7E5E0] pb-3">
              <div>
                <p className="text-[15px] font-semibold text-[#1C1917]">
                  {leftTitle}
                </p>
                <p className="text-[11px] text-[#78716C]">
                  {active.contract_title} • {active.vendor_name}
                </p>
              </div>
              <Badge variant="touchless">Source of Truth</Badge>
            </div>

            <div className="rounded-xl border border-[#86EFAC] bg-[#DCFCE7] p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#15803D]">
                [BOUNDING BOX • VERIFIED CLAUSE]
              </p>
              <p className="mt-1 text-[13px] font-semibold text-[#14532D]">
                {leftHighlight}
              </p>
            </div>

            <div className="space-y-2 rounded-xl bg-[#F5F3EF] p-4 text-xs text-[#44403C]">
              <div className="flex justify-between">
                <span className="text-[#78716C]">Purchase Order</span>
                <span className="font-semibold text-[#1C1917]">
                  {active.po_number} ({active.qty_ordered} unit)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#78716C]">Goods Receipt (BAST)</span>
                <span className="font-semibold text-[#1C1917]">
                  {active.bast_number} ({active.qty_received} unit diterima)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#78716C]">Penerima BAST</span>
                <span className="font-medium text-[#1C1917]">
                  {active.received_by}
                </span>
              </div>
              <div className="border-t border-[#E7E5E0] pt-2 text-[11px] text-[#78716C]">
                Catatan QC: {active.condition_notes}
              </div>
            </div>
          </div>

          <p className="text-xs text-[#78716C]">
            Termin: {active.payment_terms} • Diskon Volume:{" "}
            {active.volume_discount_pct}% • Berlaku hingga {active.valid_until}
          </p>
        </Card>

        {/* Right Invoice Sheet */}
        <Card className="flex flex-col justify-between space-y-4 p-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#E7E5E0] pb-3">
              <div>
                <p className="text-[15px] font-semibold text-[#1C1917]">
                  {rightTitle}
                </p>
                <p className="text-[11px] text-[#78716C]">
                  NPWP {active.vendor_npwp} • e-Faktur {active.efaktur_number}
                </p>
              </div>
              <Badge
                variant={
                  active.duplicate_detected === 1
                    ? "high_risk"
                    : active.overall_status === "hitl_review"
                      ? "hitl"
                      : "touchless"
                }
              >
                {active.duplicate_detected === 1
                  ? "Duplicate Alert"
                  : active.overall_status === "hitl_review"
                    ? "Anomaly Flagged"
                    : "Verified"}
              </Badge>
            </div>

            <div
              className={cn(
                "rounded-xl border p-3.5",
                active.overall_status === "hitl_review" ||
                  active.overall_status === "rejected"
                  ? "border-[#FDBA74] bg-[#FFEDD5]"
                  : "border-[#E7E5E0] bg-[#F5F3EF]"
              )}
            >
              <p
                className={cn(
                  "text-[10px] font-bold uppercase tracking-wider",
                  active.overall_status === "hitl_review" ||
                    active.overall_status === "rejected"
                    ? "text-[#9A3412]"
                    : "text-[#57534E]"
                )}
              >
                {active.duplicate_detected === 1
                  ? "[BOUNDING BOX • DUPLICATE DETECTED]"
                  : "[BOUNDING BOX • EXTRACTED INVOICE LINE]"}
              </p>
              <p className="mt-1 text-[13px] font-semibold text-[#1C1917]">
                {rightHighlight}
              </p>
            </div>

            <div className="space-y-2 rounded-xl bg-[#F5F3EF] p-4 text-xs text-[#44403C]">
              <div className="flex justify-between">
                <span className="text-[#78716C]">Subtotal Tagihan</span>
                <span className="font-semibold text-[#1C1917]">
                  {formatIDR(active.subtotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#78716C]">PPN 11% (e-Faktur)</span>
                <span className="font-medium text-[#1C1917]">
                  {formatIDR(active.ppn_amount)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E7E5E0] pt-2 text-sm font-semibold text-[#1C1917]">
                <span>Total Invoice</span>
                <span>{formatIDR(active.total_amount)}</span>
              </div>
              <div className="pt-1 text-[11px] text-[#78716C]">
                Rekening Tujuan: {active.bank_account}
              </div>
            </div>
          </div>

          <p className="text-xs text-[#78716C]">
            e-Faktur DJP: {active.efaktur_valid ? "Valid & Terverifikasi" : "Perlu Cek"} •{" "}
            Toleransi Sistem: {formatIDR(active.tolerance_idr)} /{" "}
            {active.tolerance_pct}%
          </p>
        </Card>
      </section>

      {/* Action Bar */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select Reviewer"
            value={reviewerIdx}
            onChange={(e) => setReviewerIdx(Number(e.target.value))}
            className="rounded-full border border-[#E7E5E0] bg-[#F5F3EF] px-3.5 py-2 text-xs font-medium text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
          >
            {REVIEWERS.map((r, idx) => (
              <option key={r.name} value={idx}>
                Reviewer: {r.name} ({r.role})
              </option>
            ))}
          </select>

          <input
            type="text"
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
            placeholder="Catatan keputusan untuk audit log (opsional)..."
            className="min-w-[240px] flex-1 rounded-full border border-[#E7E5E0] bg-white px-4 py-2 text-xs text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] pt-3">
          <p className="text-xs text-[#78716C]">
            Keputusan dicatat ke Immutable Audit Log dengan timestamp, identitas
            reviewer, dan rantai hash SHA-256.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="danger"
              disabled={isSubmitting}
              onClick={() => submitDecision("reject")}
            >
              Reject Invoice
            </Button>
            <Button
              variant="secondary"
              disabled={isSubmitting}
              onClick={openClarifyModal}
            >
              <Mail className="h-3.5 w-3.5" />
              Kirim Klarifikasi Vendor
            </Button>
            <Button
              variant="primary"
              disabled={isSubmitting}
              onClick={() => submitDecision("approve_exception")}
            >
              Approve Exception
            </Button>
          </div>
        </div>
      </Card>

      {/* Clarification Modal */}
      {clarifyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/50 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-[#E7E5E0] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[#1C1917]">
                  Kirim Email Klarifikasi ke {active.vendor_name}
                </h3>
                <p className="text-xs text-[#78716C]">
                  Draft otomatis disiapkan berdasarkan temuan XAI{" "}
                  {active.invoice_number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClarifyOpen(false)}
                className="rounded-full p-1.5 text-[#78716C] hover:bg-[#F5F3EF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              rows={8}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              className="w-full rounded-xl border border-[#E7E5E0] bg-[#F5F3EF]/50 p-3 text-xs leading-relaxed text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
            />

            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={isSubmitting}
                onClick={() => setClarifyOpen(false)}
              >
                Batal
              </Button>
              <Button
                variant="primary"
                disabled={isSubmitting}
                onClick={() => submitDecision("clarify_vendor", emailBody)}
              >
                <Mail className="h-3.5 w-3.5" />
                Kirim &amp; Catat di Audit Log
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
