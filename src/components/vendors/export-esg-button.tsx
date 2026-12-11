"use client";

import React from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Vendor } from "@/db/schema";

interface ExportEsgButtonProps {
  vendors: Vendor[];
}

export function ExportEsgButton({ vendors }: ExportEsgButtonProps) {
  function handleExport() {
    const header = [
      "Code",
      "Vendor Name",
      "City",
      "NPWP",
      "ESG Score",
      "ISO 14001 Status",
      "ISO 14001 Expiry",
      "TKDN %",
      "Carbon Rating",
      "AI Local Alternative",
    ];

    const rows = vendors.map((v) => [
      v.code,
      v.name,
      v.city,
      v.npwp,
      String(v.esg_score),
      v.iso14001_status,
      v.iso14001_expiry,
      String(v.tkdn_percent),
      v.carbon_rating,
      v.recommended_alternative ?? "-",
    ]);

    const csv = [header, ...rows]
      .map((row) =>
        row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "docuverify-vendor-esg-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Button variant="primary" onClick={handleExport}>
      <Download className="h-3.5 w-3.5" />
      Export ESG Report
    </Button>
  );
}
