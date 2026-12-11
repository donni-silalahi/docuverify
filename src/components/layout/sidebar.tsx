"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileCheck2,
  FileSearch,
  GitCompareArrows,
  LayoutDashboard,
  Leaf,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import type { SidebarSummary } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface SidebarProps {
  summary: SidebarSummary;
}

export function Sidebar({ summary }: SidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navGroups = [
    {
      title: "PROCUREMENT & MATCHING",
      items: [
        {
          href: "/",
          label: "Overview",
          icon: LayoutDashboard,
          badge: String(summary.totalDocs),
          badgeStyle: "neutral" as const,
        },
        {
          href: "/matching",
          label: "4-Way Matching",
          icon: GitCompareArrows,
          badge: String(summary.matchingCount),
          badgeStyle: "neutral" as const,
        },
        {
          href: "/hitl",
          label: "HITL Cockpit",
          icon: FileSearch,
          badge: String(summary.hitlPending),
          badgeStyle: "terracotta" as const,
        },
      ],
    },
    {
      title: "LEGAL & ESG",
      items: [
        {
          href: "/contracts",
          label: "Contract Redlining",
          icon: FileCheck2,
          badge:
            summary.highRiskContracts > 0
              ? String(summary.highRiskContracts)
              : undefined,
          badgeStyle: "danger" as const,
        },
        {
          href: "/vendors",
          label: "Vendor & Green ESG",
          icon: Leaf,
          badge: undefined,
          badgeStyle: "neutral" as const,
        },
        {
          href: "/audit",
          label: "Audit Trail",
          icon: ShieldCheck,
          badge: undefined,
          badgeStyle: "neutral" as const,
        },
      ],
    },
  ];

  const renderNavContent = () => (
    <div className="flex h-full flex-col justify-between gap-5">
      <div className="space-y-5">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EA580C] text-xs font-bold text-white">
            D
          </span>
          <span className="text-base font-semibold tracking-tight text-[#1C1917]">
            DocuVerify
          </span>
        </Link>

        <div className="space-y-0.5">
          <p className="text-xl font-semibold leading-tight text-[#1C1917]">
            Welcome back, Rina
          </p>
          <p className="text-xs text-[#78716C]">Procurement Ops Desk</p>
        </div>

        <nav className="space-y-4">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <p className="px-3 text-[10px] font-semibold tracking-wider text-[#A8A29E]">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center justify-between rounded-full px-3.5 py-2.5 text-[13px] transition-colors",
                        active
                          ? "bg-[#1C1917] font-semibold text-white"
                          : "font-medium text-[#44403C] hover:bg-[#E7E5E0]/70"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={cn(
                            "inline-flex min-w-[22px] items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            item.badgeStyle === "terracotta"
                              ? "bg-[#EA580C] text-white"
                              : item.badgeStyle === "danger"
                                ? "bg-[#FEE2E2] text-[#B91C1C]"
                                : active
                                  ? "bg-[#292524] text-[#E7E5E0]"
                                  : "bg-[#E7E5E0] text-[#57534E]"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-3">
        <div className="space-y-2 rounded-xl border border-[#E7E5E0] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#78716C]">This month</span>
            <span className="text-[#A8A29E]">{summary.totalDocs} docs</span>
          </div>
          <p className="text-lg font-semibold text-[#1C1917]">
            {summary.touchlessRatePct}% touchless
          </p>
          <div className="flex h-1.5 w-full gap-1 overflow-hidden rounded-full">
            <div
              className="rounded-full bg-[#16A34A]"
              style={{
                width: `${Math.max(summary.touchlessRatePct, 12)}%`,
              }}
            />
            <div className="flex-1 rounded-full bg-[#EA580C]" />
          </div>
          <p className="text-[11px] text-[#78716C]">
            {summary.touchlessCount} auto • {summary.hitlPending} HITL •{" "}
            {summary.highRiskContracts} risk
          </p>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-[#E7E5E0] bg-white p-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E7E5E0] text-[11px] font-semibold text-[#57534E]">
            RW
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#1C1917]">
              Rina Wijaya
            </p>
            <p className="truncate text-[11px] text-[#78716C]">
              Procurement Ops
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header */}
      <div className="flex items-center justify-between border-b border-[#E7E5E0] bg-[#F5F3EF] px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EA580C] text-xs font-bold text-white">
            D
          </span>
          <span className="text-base font-semibold text-[#1C1917]">
            DocuVerify
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E7E5E0] bg-white text-[#1C1917]"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-b border-[#E7E5E0] bg-[#F5F3EF] p-5 lg:hidden">
          {renderNavContent()}
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[#E7E5E0] bg-[#F5F3EF] p-5 lg:block">
        <div className="sticky top-5 h-[calc(100vh-2.5rem)]">
          {renderNavContent()}
        </div>
      </aside>
    </>
  );
}
