import { ShieldCheck, Bot, UserCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getAuditTrailWithVerification } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function AuditPage() {
  const { chainValid, totalEntries, entries } = getAuditTrailWithVerification();

  return (
    <AppShell>
      <div className="mx-auto max-w-[1200px] space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-medium text-[#78716C]">
              Immutable Compliance Log • SHA-256 Hash-Chained Records
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
                Audit Trail
              </h1>
              <Badge variant={chainValid ? "touchless" : "high_risk"}>
                <ShieldCheck className="h-3 w-3" />
                {chainValid
                  ? `Chain Integrity: Verified (${totalEntries} entries)`
                  : "Chain Integrity: Mismatch Detected"}
              </Badge>
            </div>
          </div>
        </header>

        <Card className="divide-y divide-[#E7E5E0] overflow-hidden">
          {entries.map((entry) => {
            const isHuman = entry.actor_type === "human";
            const badgeVariant =
              entry.action.includes("REJECT") ||
              entry.action.includes("BLOCKED") ||
              entry.action.includes("FLAGGED")
                ? "high_risk"
                : entry.action.includes("ESCALATED") ||
                    entry.action.includes("CLARIFICATION")
                  ? "hitl"
                  : "touchless";

            return (
              <div key={entry.id} className="space-y-2 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={badgeVariant}>{entry.action}</Badge>
                    <span className="text-sm font-semibold text-[#1C1917]">
                      {entry.entity_type.toUpperCase()} • {entry.entity_id}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#78716C]">
                    {entry.created_at}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[#44403C]">
                  {isHuman ? (
                    <UserCheck className="h-3.5 w-3.5 text-[#1C1917]" />
                  ) : (
                    <Bot className="h-3.5 w-3.5 text-[#EA580C]" />
                  )}
                  <span className="font-semibold text-[#1C1917]">
                    {entry.actor_name}
                  </span>
                  <span className="text-[#78716C]">({entry.actor_role})</span>
                  <span className="text-[#A8A29E]">•</span>
                  <span className="font-mono text-[11px] text-[#57534E]">
                    {entry.details_json}
                  </span>
                </div>

                <div className="rounded-lg bg-[#F5F3EF] px-3 py-1.5 font-mono text-[10px] text-[#78716C]">
                  prev: {entry.prev_hash.slice(0, 16)}... → hash:{" "}
                  <span className="font-semibold text-[#1C1917]">
                    {entry.entry_hash}
                  </span>
                </div>
              </div>
            );
          })}
        </Card>
      </div>
    </AppShell>
  );
}
