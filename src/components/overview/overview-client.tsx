"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type {
  ContractWithVendor,
  MatchingDetailRow,
  SidebarSummary,
} from "@/lib/queries";
import { cn, formatCompactIDR, formatIDR } from "@/lib/utils";

interface OverviewClientProps {
  summary: SidebarSummary;
  kpis: {
    touchlessRatePct: number;
    avgCycleTimeHours: number;
    leakagePreventedIdr: number;
    hitlPending: number;
    esgCompliantPct: number;
  };
  queue: MatchingDetailRow[];
  contracts: ContractWithVendor[];
  settings: Record<string, string>;
}

type QueueTab = "all" | "hitl" | "high_risk" | "touchless";

interface UnifiedQueueItem {
  key: string;
  kind: "invoice" | "contract";
  matchingId?: number;
  vendorName: string;
  initials: string;
  city: string;
  docNumber: string;
  amountLabel: string;
  statusCategory: "hitl" | "high_risk" | "touchless";
  statusTitle: string;
  statusSub: string;
  actionHref: string;
  actionLabel: string;
  bannerTitle: string;
  bannerSub: string;
}

function getInitials(name: string): string {
  const words = name
    .replace(/^(PT|CV)\s+/i, "")
    .trim()
    .split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function OverviewClient({
  summary,
  kpis,
  queue,
  contracts,
  settings,
}: OverviewClientProps) {
  const [activeTab, setActiveTab] = useState<QueueTab>("all");
  const [vendorFilter, setVendorFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const allItems: UnifiedQueueItem[] = useMemo(() => {
    const invoiceItems: UnifiedQueueItem[] = queue.map((row) => {
      const isHitl = row.overall_status === "hitl_review";
      const isRejected = row.overall_status === "rejected";
      const isDuplicate = row.duplicate_detected === 1;

      const statusCategory: UnifiedQueueItem["statusCategory"] = isDuplicate || isRejected
        ? "high_risk"
        : isHitl
          ? "hitl"
          : "touchless";

      let statusTitle = "• 4-Way Match 100% cocok";
      if (isDuplicate) {
        statusTitle = "• Duplikasi e-Faktur diblokir otomatis";
      } else if (isHitl && row.qty_variance > 0) {
        statusTitle = `• Selisih kuantitas +${row.qty_variance} unit vs BAST`;
      } else if (isHitl && row.price_variance_pct > 0) {
        statusTitle = `• Price mismatch +${row.price_variance_pct.toFixed(1)}% vs ${row.contract_number}`;
      } else if (row.overall_status === "approved_exception") {
        statusTitle = "• Exception disetujui oleh reviewer";
      } else if (isRejected) {
        statusTitle = "• Faktur ditolak oleh reviewer";
      } else if (row.price_variance_amount > 0) {
        statusTitle = `• Pembulatan ${formatIDR(row.price_variance_amount)} dalam toleransi`;
      }

      const statusSub =
        row.overall_status === "touchless_approved"
          ? "Touchless Approved • Automated"
          : row.overall_status === "approved_exception"
            ? `Approved Exception • ${row.decision_by ?? "Reviewer"}`
            : row.overall_status === "rejected"
              ? `Rejected • ${row.decision_by ?? "Reviewer"}`
              : "Needs HITL Review • XAI Ready";

      return {
        key: `inv-${row.id}`,
        kind: "invoice",
        matchingId: row.id,
        vendorName: row.vendor_name,
        initials: getInitials(row.vendor_name),
        city: row.vendor_city,
        docNumber: row.invoice_number,
        amountLabel: formatCompactIDR(row.subtotal),
        statusCategory,
        statusTitle,
        statusSub,
        actionHref: `/hitl?id=${row.id}`,
        actionLabel: "Open HITL Cockpit >",
        bannerTitle: `${row.vendor_name} • ${row.invoice_number} • ${formatCompactIDR(row.subtotal)}`,
        bannerSub: row.xai_reason,
      };
    });

    const flaggedContracts: UnifiedQueueItem[] = contracts
      .filter((c) => c.risk_level === "high")
      .map((c) => ({
        key: `ctr-${c.id}`,
        kind: "contract",
        vendorName: c.vendor_name,
        initials: getInitials(c.vendor_name),
        city: c.vendor_city,
        docNumber: c.contract_number,
        amountLabel: "Contract",
        statusCategory: "high_risk",
        statusTitle: `• ${c.clauses.filter((cl) => cl.status === "flagged").length} klausul penyimpangan Legal Playbook`,
        statusSub: `High Risk (${c.risk_score}/100) • Legal Redline`,
        actionHref: "/contracts",
        actionLabel: "Open Redlining >",
        bannerTitle: `${c.vendor_name} • ${c.contract_number} • Risk Score ${c.risk_score}/100`,
        bannerSub: `${c.title} — Memerlukan peninjauan redline klausul oleh Corporate Legal Counsel.`,
      }));

    return [...invoiceItems, ...flaggedContracts];
  }, [queue, contracts]);

  const vendorNames = useMemo(
    () => Array.from(new Set(allItems.map((i) => i.vendorName))),
    [allItems]
  );

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (vendorFilter !== "all" && item.vendorName !== vendorFilter) {
        return false;
      }
      if (activeTab === "hitl" && item.statusCategory !== "hitl") return false;
      if (activeTab === "high_risk" && item.statusCategory !== "high_risk")
        return false;
      if (activeTab === "touchless" && item.statusCategory !== "touchless")
        return false;

      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        const hay = `${item.vendorName} ${item.docNumber} ${item.statusTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, vendorFilter, activeTab, searchQuery]);

  const [selectedKey, setSelectedKey] = useState<string>(
    allItems[0]?.key ?? ""
  );

  const selectedItem =
    filteredItems.find((i) => i.key === selectedKey) ??
    filteredItems[0] ??
    allItems[0];

  const primaryEscalation = queue.find(
    (q) => q.overall_status === "hitl_review"
  );

  const countByTab = {
    all: allItems.length,
    hitl: allItems.filter((i) => i.statusCategory === "hitl").length,
    high_risk: allItems.filter((i) => i.statusCategory === "high_risk").length,
    touchless: allItems.filter((i) => i.statusCategory === "touchless").length,
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium text-[#78716C]">
            Procurement &amp; Legal • {summary.totalDocs} documents •{" "}
            {summary.totalVendors} active vendors
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
              Executive Overview
            </h1>
            <Badge variant={kpis.hitlPending > 0 ? "hitl" : "touchless"}>
              {kpis.hitlPending} HITL pending
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by vendor"
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="rounded-full border border-[#E7E5E0] bg-white px-3.5 py-2 text-xs font-medium text-[#44403C] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
          >
            <option value="all">All vendors</option>
            {vendorNames.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>

          <Link
            href="/matching"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#292524]"
          >
            <Plus className="h-3.5 w-3.5" />
            Upload Document
          </Link>

          <span className="hidden text-[11px] text-[#78716C] sm:inline">
            Thu 10 Dec 2026
          </span>
        </div>
      </header>

      {/* 5-Card Compact KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <Card className="p-4">
          <p className="text-[11px] font-medium text-[#78716C]">
            Touchless Rate
          </p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-[22px] font-semibold leading-none text-[#1C1917]">
              {kpis.touchlessRatePct}%
            </span>
            <span className="text-[11px] font-medium text-[#16A34A]">
              • &ge; 80% target
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-medium text-[#78716C]">
            Avg Cycle Time
          </p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-[22px] font-semibold leading-none text-[#1C1917]">
              {kpis.avgCycleTimeHours}h
            </span>
            <span className="text-[11px] font-medium text-[#16A34A]">
              • -75% vs 5d
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-medium text-[#78716C]">
            Leakage Prevented
          </p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-[22px] font-semibold leading-none text-[#1C1917]">
              {formatCompactIDR(kpis.leakagePreventedIdr)}
            </span>
            <span className="text-[11px] font-medium text-[#EA580C]">
              • 100% caught
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-medium text-[#78716C]">HITL Pending</p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-[22px] font-semibold leading-none text-[#1C1917]">
              {kpis.hitlPending}
            </span>
            <span className="text-[11px] font-medium text-[#D97706]">
              • needs review
            </span>
          </div>
        </Card>

        <Card className="col-span-2 p-4 sm:col-span-1">
          <p className="text-[11px] font-medium text-[#78716C]">
            ESG Compliant
          </p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-[22px] font-semibold leading-none text-[#1C1917]">
              {kpis.esgCompliantPct}%
            </span>
            <span className="text-[11px] font-medium text-[#16A34A]">
              • ISO 14001
            </span>
          </div>
        </Card>
      </section>

      {/* 2-Column Asymmetric Body */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_330px]">
        {/* Left: Document Queue */}
        <Card className="flex flex-col justify-between p-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#1C1917]">
                  Document Queue
                </h2>
                <span className="text-sm font-medium text-[#78716C]">
                  {filteredItems.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: `All ${countByTab.all}` },
                      { id: "hitl", label: `HITL ${countByTab.hitl}` },
                      {
                        id: "high_risk",
                        label: `High Risk ${countByTab.high_risk}`,
                      },
                      {
                        id: "touchless",
                        label: `Touchless ${countByTab.touchless}`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                        activeTab === tab.id
                          ? "bg-[#1C1917] font-semibold text-white"
                          : "bg-[#F5F3EF] text-[#57534E] hover:bg-[#E7E5E0]"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search vendor or doc..."
                    className="w-44 rounded-full border border-[#E7E5E0] bg-[#F5F3EF]/60 py-1.5 pl-8 pr-3 text-xs text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {filteredItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E7E5E0] p-8 text-center text-xs text-[#78716C]">
                  Tidak ada dokumen yang cocok dengan filter saat ini.
                </div>
              ) : (
                filteredItems.map((item) => {
                  const isSelected = selectedItem?.key === item.key;
                  const avatarTone =
                    item.statusCategory === "hitl"
                      ? "bg-[#FFEDD5] text-[#EA580C]"
                      : item.statusCategory === "high_risk"
                        ? "bg-[#FEE2E2] text-[#B91C1C]"
                        : "bg-[#DCFCE7] text-[#15803D]";

                  const statusTextColor =
                    item.statusCategory === "hitl"
                      ? "text-[#B45309]"
                      : item.statusCategory === "high_risk"
                        ? "text-[#B91C1C]"
                        : "text-[#15803D]";

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSelectedKey(item.key)}
                      className={cn(
                        "flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors",
                        isSelected
                          ? "border-[#FED7AA] bg-[#FFF7ED]"
                          : "border-transparent hover:border-[#E7E5E0] hover:bg-[#F5F3EF]/50"
                      )}
                    >
                      <div className="flex min-w-[210px] items-center gap-3">
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                            avatarTone
                          )}
                        >
                          {item.initials}
                        </span>
                        <div>
                          <p className="text-[13px] font-semibold text-[#1C1917]">
                            {item.vendorName}
                          </p>
                          <p className="text-[11px] text-[#78716C]">
                            {item.city} • {item.docNumber} • {item.amountLabel}
                          </p>
                        </div>
                      </div>

                      <div className="text-left sm:text-right">
                        <p className={cn("text-xs font-semibold", statusTextColor)}>
                          {item.statusTitle}
                        </p>
                        <p className="text-[11px] text-[#78716C]">
                          {item.statusSub}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Quick-Action Banner */}
          {selectedItem && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FFEDD5] p-3.5">
              <div className="min-w-[220px] flex-1 space-y-0.5">
                <p className="text-[13px] font-semibold text-[#1C1917]">
                  {selectedItem.bannerTitle}
                </p>
                <p className="line-clamp-1 text-[11px] text-[#78716C]">
                  {selectedItem.bannerSub}
                </p>
              </div>
              <Link
                href={selectedItem.actionHref}
                className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#F5F3EF]"
              >
                {selectedItem.actionLabel}
              </Link>
            </div>
          )}
        </Card>

        {/* Right Column */}
        <div className="flex flex-col gap-4">
          {/* Status Breakdown Card */}
          <Card className="space-y-3.5 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#1C1917]">
                4-Way &amp; Risk Status{" "}
                <span className="text-[#78716C]">{summary.totalDocs}</span>
              </h2>
              <span className="rounded-full bg-[#F5F3EF] px-2.5 py-1 text-[11px] font-medium text-[#57534E]">
                This month
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#16A34A]">
                  • Touchless Approved
                </span>
                <span className="font-semibold text-[#1C1917]">
                  {summary.touchlessCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#EA580C]">
                  • HITL Exception Queue
                </span>
                <span className="font-semibold text-[#1C1917]">
                  {summary.hitlPending}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#B91C1C]">
                  • High Risk Contracts
                </span>
                <span className="font-semibold text-[#1C1917]">
                  {summary.highRiskContracts}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#78716C]">
                  • Active Vendors Audited
                </span>
                <span className="font-semibold text-[#1C1917]">
                  {summary.totalVendors}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F5F3EF] p-3 text-[11px] leading-relaxed text-[#78716C]">
              Dynamic tolerance: {formatIDR(Number(settings.tolerance_idr ?? 100))}{" "}
              or {settings.tolerance_pct ?? "0.1"}%. Anomalies &gt;{" "}
              {settings.hitl_threshold_pct ?? "0.5"}% auto-route to HITL
              Cockpit.
            </div>
          </Card>

          {/* Dark Espresso HITL Escalation Ladder */}
          <div className="flex flex-1 flex-col justify-between gap-3 rounded-2xl bg-[#1C1917] p-5 text-white">
            <div className="space-y-3">
              <div>
                <h2 className="text-[15px] font-semibold">
                  HITL Escalation Ladder{" "}
                  <span className="text-[#A8A29E]">{kpis.hitlPending}</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#A8A29E]">
                  When an invoice fails 4-way tolerance check
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-lg bg-[#292524] px-3 py-2.5 text-xs">
                  <span className="font-semibold text-[#EA580C]">Step 1</span>
                  <span className="flex-1 px-3 text-[#E7E5E0]">
                    OCR &amp; e-Faktur Validated
                  </span>
                  <span className="font-semibold text-[#16A34A]">Done</span>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-[#292524] px-3 py-2.5 text-xs">
                  <span className="font-semibold text-[#EA580C]">Step 2</span>
                  <span className="flex-1 px-3 text-[#E7E5E0]">
                    {primaryEscalation
                      ? `4-Way Alert (+${primaryEscalation.price_variance_pct.toFixed(1)}%)`
                      : "All Invoices Reconciled"}
                  </span>
                  <span className="font-semibold text-[#F97316]">
                    {primaryEscalation ? "Flagged" : "Clear"}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-[#292524] px-3 py-2.5 text-xs">
                  <span className="font-semibold text-[#A8A29E]">Step 3</span>
                  <span className="flex-1 px-3 text-[#E7E5E0]">
                    Human Review (Rina / Budi)
                  </span>
                  <span className="font-semibold text-[#FBBF24]">
                    {primaryEscalation ? "Waiting" : "Done"}
                  </span>
                </div>
              </div>
            </div>

            <Link
              href={primaryEscalation ? `/hitl?id=${primaryEscalation.id}` : "/hitl"}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-[13px] font-semibold text-[#1C1917] transition-colors hover:bg-[#F5F3EF]"
            >
              <span>
                {primaryEscalation
                  ? `Review ${primaryEscalation.invoice_number}`
                  : "Open HITL Cockpit"}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
