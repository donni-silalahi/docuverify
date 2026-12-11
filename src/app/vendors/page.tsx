import { AlertTriangle, Leaf, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ExportEsgButton } from "@/components/vendors/export-esg-button";
import { getVendors } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default function VendorsPage() {
  const vendors = getVendors();
  const validIsoCount = vendors.filter(
    (v) => v.iso14001_status === "valid"
  ).length;
  const expiringCount = vendors.filter(
    (v) => v.iso14001_status !== "valid"
  ).length;
  const avgEsg =
    vendors.length > 0
      ? Math.round(
          vendors.reduce((sum, v) => sum + v.esg_score, 0) / vendors.length
        )
      : 0;
  const compliantPct =
    vendors.length > 0 ? Math.round((validIsoCount / vendors.length) * 100) : 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-[1200px] space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-medium text-[#78716C]">
              Industry 5.0 Sustainable Procurement • {vendors.length} Active
              Vendors
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
                Vendor &amp; Green ESG Auditor
              </h1>
              <Badge variant="touchless">
                {compliantPct}% ISO 14001 Valid
              </Badge>
            </div>
          </div>

          <ExportEsgButton vendors={vendors} />
        </header>

        {/* 3 ESG Summary KPI Cards */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-[11px] font-medium text-[#78716C]">
              Avg Vendor ESG Score
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[#1C1917]">
                {avgEsg} / 100
              </span>
              <span className="text-xs font-medium text-[#16A34A]">
                • Industry 5.0 Index
              </span>
            </div>
          </Card>

          <Card className="p-4">
            <p className="text-[11px] font-medium text-[#78716C]">
              ISO 14001 Compliance
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[#1C1917]">
                {validIsoCount} / {vendors.length}
              </span>
              <span className="text-xs font-medium text-[#16A34A]">
                • {compliantPct}% active certified
              </span>
            </div>
          </Card>

          <Card className="p-4">
            <p className="text-[11px] font-medium text-[#78716C]">
              Expiring Certificates (&lt; 30d)
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[#1C1917]">
                {expiringCount} Vendor
              </span>
              <span className="text-xs font-medium text-[#EA580C]">
                • AI backup ready
              </span>
            </div>
          </Card>
        </section>

        {/* Vendor Cards */}
        <section className="space-y-3">
          {vendors.map((vendor) => {
            const isAlert = vendor.iso14001_status !== "valid";
            return (
              <Card
                key={vendor.id}
                className={cn(
                  "space-y-3 p-5",
                  isAlert && "border-[#FED7AA] bg-[#FFF7ED]"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-[#1C1917]">
                        {vendor.name}
                      </h2>
                      <span className="text-xs text-[#78716C]">
                        ({vendor.city}) • NPWP {vendor.npwp}
                      </span>
                    </div>
                    <p
                      className={cn(
                        "text-xs",
                        isAlert
                          ? "font-medium text-[#9A3412]"
                          : "text-[#78716C]"
                      )}
                    >
                      ISO 14001:{" "}
                      {isAlert
                        ? `Expiring (${vendor.iso14001_expiry})`
                        : `Valid until ${vendor.iso14001_expiry}`}{" "}
                      • TKDN {vendor.tkdn_percent}% • Carbon Rating{" "}
                      {vendor.carbon_rating}
                      {vendor.halal_cert
                        ? ` • Halal Cert ${vendor.halal_cert}`
                        : ""}
                    </p>
                  </div>

                  <Badge variant={isAlert ? "hitl" : "touchless"}>
                    <Leaf className="h-3 w-3" />
                    ESG Score: {vendor.esg_score}/100
                  </Badge>
                </div>

                {vendor.recommended_alternative && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#FDBA74] bg-[#FFEDD5] px-3.5 py-2.5 text-xs text-[#9A3412]">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#EA580C]" />
                    <span>
                      <strong className="font-semibold">
                        AI Resilience Recommendation:
                      </strong>{" "}
                      Siapkan vendor lokal alternatif —{" "}
                      <strong className="font-semibold">
                        {vendor.recommended_alternative}
                      </strong>
                    </span>
                  </div>
                )}

                {!isAlert && (
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#15803D]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      Lolos audit keberlanjutan &amp; ketahanan rantai pasok
                    </span>
                  </div>
                )}
              </Card>
            );
          })}
        </section>
      </div>
    </AppShell>
  );
}
