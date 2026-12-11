"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Settings2,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { MatchingDetailRow } from "@/lib/queries";
import { cn, formatIDR } from "@/lib/utils";

interface MatchingClientProps {
  records: MatchingDetailRow[];
  settings: Record<string, string>;
}

interface IngestResultState {
  mode: string;
  confidencePct: number;
  matchingId: number;
  invoiceNumber: string;
  vendorName: string;
  overallStatus: string;
  xaiReason: string;
  auditHash: string;
}

export function MatchingClient({ records, settings }: MatchingClientProps) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<number>(records[0]?.id ?? 0);
  const [isDragging, setIsDragging] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestResult, setIngestResult] = useState<IngestResultState | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [toleranceOpen, setToleranceOpen] = useState(false);
  const [toleranceIdr, setToleranceIdr] = useState(
    Number(settings.tolerance_idr ?? 100)
  );
  const [tolerancePct, setTolerancePct] = useState(
    Number(settings.tolerance_pct ?? 0.1)
  );
  const [hitlThresholdPct, setHitlThresholdPct] = useState(
    Number(settings.hitl_threshold_pct ?? 0.5)
  );
  const [savingTolerance, setSavingTolerance] = useState(false);
  const [toleranceSavedMsg, setToleranceSavedMsg] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (!records.some((r) => r.id === selectedId) && records[0]) {
      setSelectedId(records[0].id);
    }
  }, [records, selectedId]);

  const active = records.find((r) => r.id === selectedId) ?? records[0];

  async function runIngestion(options: { file?: File; preset?: string }) {
    setIsIngesting(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      if (options.file) {
        formData.append("file", options.file);
      }
      if (options.preset) {
        formData.append("preset", options.preset);
        formData.append("fileName", `simulation-${options.preset}.pdf`);
      }

      const res = await fetch("/api/ingest", {
        method: "POST",
        body: formData,
      });

      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        mode?: string;
        confidencePct?: number;
        matchingId?: number;
        invoiceNumber?: string;
        vendorName?: string;
        overallStatus?: string;
        xaiReason?: string;
        auditLog?: { entry_hash: string };
      };

      if (!res.ok || !json.ok || !json.matchingId) {
        setErrorMsg(json.message ?? "Gagal memproses dokumen.");
        return;
      }

      setIngestResult({
        mode: json.mode ?? "demo_fallback",
        confidencePct: json.confidencePct ?? 99.2,
        matchingId: json.matchingId,
        invoiceNumber: json.invoiceNumber ?? "",
        vendorName: json.vendorName ?? "",
        overallStatus: json.overallStatus ?? "hitl_review",
        xaiReason: json.xaiReason ?? "",
        auditHash: json.auditLog?.entry_hash ?? "",
      });
      setSelectedId(json.matchingId);
      router.refresh();
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan saat memproses dokumen.");
    } finally {
      setIsIngesting(false);
    }
  }

  async function saveToleranceRules(e: React.FormEvent) {
    e.preventDefault();
    setSavingTolerance(true);
    setToleranceSavedMsg(null);
    try {
      const res = await fetch("/api/settings/tolerance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toleranceIdr: Number(toleranceIdr),
          tolerancePct: Number(tolerancePct),
          hitlThresholdPct: Number(hitlThresholdPct),
        }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!res.ok || !json.ok) {
        setToleranceSavedMsg(json.message ?? "Gagal menyimpan aturan toleransi.");
        return;
      }
      setToleranceSavedMsg("Aturan toleransi dinamis diperbarui & tercatat di Audit Log.");
      router.refresh();
    } finally {
      setSavingTolerance(false);
    }
  }

  const priceMismatch =
    active && active.price_variance_pct > hitlThresholdPct;
  const qtyMismatch = active && active.qty_variance !== 0;
  const isDuplicate = active && active.duplicate_detected === 1;
  const hasInvoiceAnomaly = priceMismatch || qtyMismatch || isDuplicate;

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium text-[#78716C]">
            Multi-Modal IDP • Bahasa Indonesia &amp; English • e-Faktur &amp; BoQ
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
              Ingestion &amp; 4-Way Match
            </h1>
            <Badge variant="hitl">
              Tolerance: {formatIDR(toleranceIdr)} / {tolerancePct}%
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => setToleranceOpen((prev) => !prev)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Configure Tolerance
          </Button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#292524]">
            {isIngesting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileUp className="h-3.5 w-3.5" />
            )}
            <span>+ Batch Upload PDF / Scan</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.docx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void runIngestion({ file: f });
              }}
            />
          </label>
        </div>
      </header>

      {/* Dynamic Tolerance Panel */}
      {toleranceOpen && (
        <Card className="p-5">
          <form
            onSubmit={saveToleranceRules}
            className="flex flex-wrap items-end gap-4"
          >
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#78716C]">
                Toleransi Pembulatan (IDR)
              </label>
              <input
                type="number"
                min={0}
                value={toleranceIdr}
                onChange={(e) => setToleranceIdr(Number(e.target.value))}
                className="w-36 rounded-xl border border-[#E7E5E0] bg-[#F5F3EF]/60 px-3 py-2 text-xs font-semibold text-[#1C1917]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#78716C]">
                Toleransi Auto-Approve (%)
              </label>
              <input
                type="number"
                step="0.05"
                min={0}
                value={tolerancePct}
                onChange={(e) => setTolerancePct(Number(e.target.value))}
                className="w-36 rounded-xl border border-[#E7E5E0] bg-[#F5F3EF]/60 px-3 py-2 text-xs font-semibold text-[#1C1917]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#78716C]">
                Ambang Eskalasi HITL (%)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={hitlThresholdPct}
                onChange={(e) => setHitlThresholdPct(Number(e.target.value))}
                className="w-36 rounded-xl border border-[#E7E5E0] bg-[#F5F3EF]/60 px-3 py-2 text-xs font-semibold text-[#1C1917]"
              />
            </div>

            <Button type="submit" variant="primary" disabled={savingTolerance}>
              {savingTolerance ? "Saving..." : "Simpan Aturan Toleransi"}
            </Button>

            {toleranceSavedMsg && (
              <p className="text-xs font-medium text-[#16A34A]">
                {toleranceSavedMsg}
              </p>
            )}
          </form>
        </Card>
      )}

      {/* Multi-Modal Dropzone + Live AI Simulations */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void runIngestion({ file: f });
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed bg-white p-6 text-center transition-colors",
          isDragging ? "border-[#EA580C] bg-[#FFF7ED]" : "border-[#D6D3CD]"
        )}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F3EF] text-[#1C1917]">
          {isIngesting ? (
            <Loader2 className="h-5 w-5 animate-spin text-[#EA580C]" />
          ) : (
            <FileUp className="h-5 w-5" />
          )}
        </div>
        <p className="text-[15px] font-semibold text-[#1C1917]">
          Drop Invoice, PO, BAST, or Contract PDF / Images Here
        </p>
        <p className="text-xs text-[#78716C]">
          Ekstraksi otomatis entitas NPWP / e-Faktur &amp; langsung menjalankan
          4-Way Cross-Document Matching ke SQLite
        </p>

        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#78716C]">
            <Sparkles className="h-3 w-3 text-[#EA580C]" />
            Uji Instan AI Pipeline:
          </span>
          <button
            type="button"
            disabled={isIngesting}
            onClick={() => void runIngestion({ preset: "price_mismatch" })}
            className="rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-3 py-1 text-[11px] font-semibold text-[#B45309] hover:bg-[#FFEDD5] disabled:opacity-50"
          >
            Simulasi: Selisih Harga +4.7%
          </button>
          <button
            type="button"
            disabled={isIngesting}
            onClick={() => void runIngestion({ preset: "touchless_ok" })}
            className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-[#DCFCE7] disabled:opacity-50"
          >
            Simulasi: Lolos Toleransi Rp 50
          </button>
          <button
            type="button"
            disabled={isIngesting}
            onClick={() => void runIngestion({ preset: "duplicate_efaktur" })}
            className="rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-50"
          >
            Simulasi: Duplikat e-Faktur
          </button>
        </div>

        {errorMsg && (
          <p className="mt-2 text-xs font-semibold text-[#B91C1C]">
            {errorMsg}
          </p>
        )}

        {ingestResult && (
          <div className="mt-3 flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E5E0] bg-[#F5F3EF] p-4 text-left text-xs">
            <div className="min-w-[240px] flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <FileText className="h-4 w-4 text-[#EA580C]" />
                <span className="font-semibold text-[#1C1917]">
                  {ingestResult.invoiceNumber} • {ingestResult.vendorName}
                </span>
                <Badge
                  variant={
                    ingestResult.overallStatus === "touchless_approved"
                      ? "touchless"
                      : "hitl"
                  }
                >
                  {ingestResult.overallStatus === "touchless_approved"
                    ? "Touchless Approved"
                    : "Routed to HITL"}
                </Badge>
                <Badge variant="neutral">
                  {ingestResult.mode === "gemini_live"
                    ? "Gemini Live"
                    : "Demo AI Fallback"}{" "}
                  ({ingestResult.confidencePct}%)
                </Badge>
              </div>
              <p className="text-[11px] text-[#44403C]">
                {ingestResult.xaiReason}
              </p>
              {ingestResult.auditHash && (
                <p className="font-mono text-[10px] text-[#78716C]">
                  Audit Hash: {ingestResult.auditHash.slice(0, 28)}...
                </p>
              )}
            </div>

            {ingestResult.overallStatus === "hitl_review" && (
              <Link
                href={`/hitl?id=${ingestResult.matchingId}`}
                className="inline-flex items-center gap-1 rounded-full bg-[#1C1917] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#292524]"
              >
                <span>Buka HITL Cockpit</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Active 4-Way Cross-Validation Card */}
      {active && (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">
                Active 4-Way Cross-Validation: {active.invoice_number} (
                {active.vendor_name})
              </h2>
              <p className="text-xs text-[#78716C]">
                Pilih batch dokumen untuk melihat rincian pencocokan 4-arah
                secara simultan.
              </p>
            </div>

            {active.overall_status === "hitl_review" && (
              <Link
                href={`/hitl?id=${active.id}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1917] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#292524]"
              >
                <span>Tinjau di HITL Cockpit</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {records.map((rec) => {
              const isSelected = rec.id === active.id;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedId(rec.id)}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                    isSelected
                      ? "bg-[#1C1917] font-semibold text-white"
                      : "bg-[#F5F3EF] text-[#57534E] hover:bg-[#E7E5E0]"
                  )}
                >
                  {rec.invoice_number} •{" "}
                  {rec.overall_status === "hitl_review"
                    ? "HITL"
                    : rec.overall_status === "rejected"
                      ? "Rejected"
                      : "Touchless"}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5 rounded-xl bg-[#F5F3EF] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#78716C]">
                1. {active.contract_number}
              </p>
              <p className="text-[15px] font-semibold text-[#1C1917]">
                {formatIDR(active.agreed_unit_price)} / unit
              </p>
              <p className="flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {active.volume_discount_pct > 0
                    ? `Diskon volume ${active.volume_discount_pct}% aktif`
                    : `Termin ${active.payment_terms}`}
                </span>
              </p>
            </div>

            <div className="space-y-1.5 rounded-xl bg-[#F5F3EF] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#78716C]">
                2. PURCHASE ORDER
              </p>
              <p className="text-[15px] font-semibold text-[#1C1917]">
                {active.qty_ordered}x {active.invoice_item_name}
              </p>
              <p className="flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{active.po_number} Matched</span>
              </p>
            </div>

            <div className="space-y-1.5 rounded-xl bg-[#F5F3EF] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#78716C]">
                3. BAST / RECEIPT
              </p>
              <p className="text-[15px] font-semibold text-[#1C1917]">
                {active.qty_received} Unit Diterima
              </p>
              <p className="flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{active.bast_number} Verified</span>
              </p>
            </div>

            <div
              className={cn(
                "space-y-1.5 rounded-xl border p-4",
                hasInvoiceAnomaly
                  ? "border-[#FED7AA] bg-[#FFF7ED]"
                  : "border-transparent bg-[#F5F3EF]"
              )}
            >
              <p
                className={cn(
                  "text-[11px] font-semibold uppercase tracking-wide",
                  hasInvoiceAnomaly ? "text-[#B45309]" : "text-[#78716C]"
                )}
              >
                4. INVOICE &amp; e-FAKTUR
              </p>
              <p className="text-[15px] font-semibold text-[#1C1917]">
                {formatIDR(active.invoice_unit_price)} / unit
              </p>
              <p
                className={cn(
                  "flex items-center gap-1 text-xs font-semibold",
                  hasInvoiceAnomaly ? "text-[#EA580C]" : "text-[#16A34A]"
                )}
              >
                {hasInvoiceAnomaly ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {isDuplicate
                    ? "Duplikat e-Faktur terdeteksi"
                    : qtyMismatch
                      ? `Ditagih ${active.qty_billed} vs BAST ${active.qty_received}`
                      : priceMismatch
                        ? `Selisih +${active.price_variance_pct.toFixed(2)}% (> ${hitlThresholdPct}%)`
                        : "100% Lolos Toleransi"}
                </span>
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F5F3EF] p-3.5 text-xs text-[#44403C]">
            <span className="font-semibold text-[#1C1917]">AI Summary: </span>
            {active.xai_reason}{" "}
            <span className="text-[#78716C]">({active.citation_ref})</span>
          </div>
        </Card>
      )}
    </div>
  );
}
