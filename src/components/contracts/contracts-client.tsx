"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Plus, ShieldCheck, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Vendor } from "@/db/schema";
import type { ContractWithVendor } from "@/lib/queries";
import { cn, formatIDR } from "@/lib/utils";

interface ContractsClientProps {
  contracts: ContractWithVendor[];
  vendors: Vendor[];
}

const SAMPLE_RISKY_DRAFT = `Pasal 8.4: Kontrak diperpanjang otomatis selama 12 bulan tanpa pemberitahuan tertulis dari salah satu pihak.
Pasal 11.2: Keterlambatan pembayaran dikenakan denda 0.5% per hari tanpa batas maksimal.
Pasal 14.1: Pelanggan menanggung ganti rugi tidak terbatas dan sengketa diselesaikan melalui arbitrase di Singapura.`;

export function ContractsClient({ contracts, vendors }: ContractsClientProps) {
  const router = useRouter();
  const [selectedContractId, setSelectedContractId] = useState<number>(
    contracts.find((c) => c.risk_level === "high")?.id ?? contracts[0]?.id ?? 0
  );
  const [isUpdating, setIsUpdating] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    hash: string;
  } | null>(null);

  const [showAnalyzeForm, setShowAnalyzeForm] = useState(false);
  const [contractNumber, setContractNumber] = useState("MSA-2026-099");
  const [vendorId, setVendorId] = useState<number>(vendors[0]?.id ?? 1);
  const [title, setTitle] = useState("Perjanjian Layanan Cloud & Managed IT");
  const [itemName, setItemName] = useState("Managed IT Support");
  const [agreedUnitPrice, setAgreedUnitPrice] = useState(12_000_000);
  const [draftText, setDraftText] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  useEffect(() => {
    if (!contracts.some((c) => c.id === selectedContractId) && contracts[0]) {
      setSelectedContractId(contracts[0].id);
    }
  }, [contracts, selectedContractId]);

  const active =
    contracts.find((c) => c.id === selectedContractId) ?? contracts[0];

  async function applyRedline(
    mode: "accept_clause" | "reject_clause" | "accept_all",
    clauseId?: string
  ) {
    if (!active) return;
    setIsUpdating(true);
    try {
      const res = await fetch(`/api/contracts/${active.id}/redline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          clauseId,
          reviewerName: "Sari Dewi",
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        auditLog?: { entry_hash: string };
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          message: json.message ?? "Gagal memperbarui redline kontrak.",
          hash: "",
        });
        return;
      }
      setFeedback({
        message: `${active.contract_number} diperbarui & skor risiko dihitung ulang.`,
        hash: json.auditLog?.entry_hash ?? "",
      });
      router.refresh();
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleAnalyzeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsAnalyzing(true);
    try {
      const res = await fetch("/api/contracts/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractNumber,
          vendorId: Number(vendorId),
          title,
          itemName,
          agreedUnitPrice: Number(agreedUnitPrice),
          paymentTerms: "Net 30",
          draftText,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        mode?: string;
        message?: string;
        contract?: { id: number; contract_number: string; risk_score: number };
        auditLog?: { entry_hash: string };
      };
      if (!res.ok || !json.ok || !json.contract) {
        setFeedback({
          message: json.message ?? "Gagal menganalisis draf kontrak.",
          hash: "",
        });
        return;
      }

      setFeedback({
        message: `${json.contract.contract_number} dianalisis (${json.mode === "gemini_live" ? "Gemini Live" : "Demo AI Fallback"}) — Risk Score ${json.contract.risk_score}/100.`,
        hash: json.auditLog?.entry_hash ?? "",
      });
      setSelectedContractId(json.contract.id);
      setShowAnalyzeForm(false);
      router.refresh();
    } finally {
      setIsAnalyzing(false);
    }
  }

  if (!active) {
    return null;
  }

  const flaggedCount = active.clauses.filter(
    (c) => c.status === "flagged" || c.status === "rejected"
  ).length;

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium text-[#78716C]">
            Corporate Legal Counsel • Playbook Semantic Comparison
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
              Contract Redlining &amp; Risk
            </h1>
            <Badge
              variant={
                active.risk_level === "high"
                  ? "high_risk"
                  : active.risk_level === "medium"
                    ? "hitl"
                    : "touchless"
              }
            >
              {active.risk_level.toUpperCase()} RISK ({active.risk_score}/100) •{" "}
              {flaggedCount} Deviations
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => setShowAnalyzeForm((prev) => !prev)}
          >
            <Plus className="h-3.5 w-3.5" />
            Analyze New Contract Draft
          </Button>

          {active.clauses.length > 0 && flaggedCount > 0 && (
            <Button
              variant="primary"
              disabled={isUpdating}
              onClick={() => applyRedline("accept_all")}
            >
              <Check className="h-3.5 w-3.5" />
              Accept All AI Redlines
            </Button>
          )}
        </div>
      </header>

      {/* AI Contract Draft Analyzer Form */}
      {showAnalyzeForm && (
        <Card className="space-y-4 border-[#FED7AA] bg-[#FFF7ED]/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">
                AI Contract Risk &amp; Redline Analyzer
              </h2>
              <p className="text-xs text-[#78716C]">
                Tempelkan draf klausul vendor untuk dibandingkan otomatis
                terhadap Legal Playbook perusahaan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDraftText(SAMPLE_RISKY_DRAFT)}
              className="inline-flex items-center gap-1 rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-3 py-1.5 text-[11px] font-semibold text-[#B45309] hover:bg-[#FFEDD5]"
            >
              <Sparkles className="h-3 w-3" />
              Load Sample Risky Draft
            </button>
          </div>

          <form onSubmit={handleAnalyzeSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#78716C]">
                  Nomor Kontrak
                </label>
                <input
                  type="text"
                  required
                  value={contractNumber}
                  onChange={(e) => setContractNumber(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-xs text-[#1C1917]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#78716C]">
                  Vendor
                </label>
                <select
                  value={vendorId}
                  onChange={(e) => setVendorId(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-xs text-[#1C1917]"
                >
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 lg:col-span-2">
                <label className="block text-[11px] font-medium text-[#78716C]">
                  Judul Kontrak
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-xs text-[#1C1917]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#78716C]">
                  Harga Satuan (IDR)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={agreedUnitPrice}
                  onChange={(e) => setAgreedUnitPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-xs text-[#1C1917]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#78716C]">
                Objek Pengadaan
              </label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-xs text-[#1C1917]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#78716C]">
                Teks Draf Klausul Vendor (min. 10 karakter)
              </label>
              <textarea
                rows={4}
                required
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Tempelkan pasal kontrak dari vendor di sini..."
                className="w-full rounded-xl border border-[#E7E5E0] bg-white p-3 text-xs leading-relaxed text-[#1C1917]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowAnalyzeForm(false)}
              >
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={isAnalyzing}>
                {isAnalyzing ? "Menganalisis..." : "Jalankan AI Risk & Redline"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Contract Selector Pills */}
      <div className="flex flex-wrap gap-2">
        {contracts.map((c) => {
          const isSelected = c.id === active.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedContractId(c.id);
                setFeedback(null);
              }}
              className={cn(
                "rounded-full px-4 py-2 text-xs font-medium transition-colors",
                isSelected
                  ? "bg-[#1C1917] font-semibold text-white"
                  : "border border-[#E7E5E0] bg-white text-[#44403C] hover:bg-[#F5F3EF]"
              )}
            >
              {c.contract_number} • {c.vendor_name} ({c.risk_score}/100)
            </button>
          );
        })}
      </div>

      {/* Feedback */}
      {feedback && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs text-[#14532D]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
            <div>
              <p className="font-semibold">{feedback.message}</p>
              {feedback.hash && (
                <p className="font-mono text-[11px] text-[#15803D]">
                  SHA-256 Audit Hash: {feedback.hash.slice(0, 24)}...
                </p>
              )}
            </div>
          </div>
          <Link
            href="/audit"
            className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#15803D]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Audit Trail
          </Link>
        </div>
      )}

      {/* Contract Metadata Strip */}
      <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
        <div>
          <p className="text-[11px] text-[#78716C]">Objek Pengadaan</p>
          <p className="mt-0.5 text-xs font-semibold text-[#1C1917]">
            {active.item_name}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#78716C]">Harga Kontrak</p>
          <p className="mt-0.5 text-xs font-semibold text-[#1C1917]">
            {formatIDR(active.agreed_unit_price)} / unit
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#78716C]">Termin &amp; Diskon</p>
          <p className="mt-0.5 text-xs font-semibold text-[#1C1917]">
            {active.payment_terms} • Diskon {active.volume_discount_pct}%
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#78716C]">Berlaku Hingga</p>
          <p className="mt-0.5 text-xs font-semibold text-[#1C1917]">
            {active.valid_until}
          </p>
        </div>
      </Card>

      {/* Clauses List */}
      {active.clauses.length === 0 ? (
        <Card className="p-8 text-center">
          <Badge variant="touchless">Compliant with Legal Playbook</Badge>
          <p className="mt-2 text-sm font-semibold text-[#1C1917]">
            Tidak ditemukan penyimpangan klausul pada {active.contract_number}
          </p>
          <p className="mt-1 text-xs text-[#78716C]">
            Seluruh pasal sesuai dengan standar Legal Playbook perusahaan (Risk
            Score {active.risk_score}/100).
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {active.clauses.map((clause) => (
            <Card key={clause.id} className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#1C1917]">
                    {clause.article} — {clause.title}
                  </h2>
                  <p className="text-xs text-[#78716C]">{clause.rationale}</p>
                </div>

                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      clause.status === "accepted"
                        ? "touchless"
                        : clause.status === "rejected"
                          ? "hitl"
                          : "high_risk"
                    }
                  >
                    {clause.status === "accepted"
                      ? "AI Redline Accepted"
                      : clause.status === "rejected"
                        ? "Kept Vendor Draft"
                        : "Flagged Deviation"}
                  </Badge>

                  {clause.status !== "accepted" && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isUpdating}
                      onClick={() => applyRedline("accept_clause", clause.id)}
                    >
                      <Check className="h-3 w-3" />
                      Accept Redline
                    </Button>
                  )}

                  {clause.status === "flagged" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isUpdating}
                      onClick={() => applyRedline("reject_clause", clause.id)}
                    >
                      <X className="h-3 w-3" />
                      Keep Original
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="space-y-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#B91C1C]">
                    VENDOR DRAFT (MERUGIKAN)
                  </p>
                  <p className="text-[13px] leading-relaxed text-[#7F1D1D]">
                    &ldquo;{clause.vendorDraft}&rdquo;
                  </p>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#15803D]">
                    AI SUGGESTED REDLINE ({clause.playbookRef})
                  </p>
                  <p className="text-[13px] font-medium leading-relaxed text-[#14532D]">
                    &ldquo;{clause.aiRedline}&rdquo;
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
