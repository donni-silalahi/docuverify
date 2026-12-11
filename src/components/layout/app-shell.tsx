import React from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { getSidebarSummary } from "@/lib/queries";

export function AppShell({ children }: { children: React.ReactNode }) {
  const summary = getSidebarSummary();

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F3EF] lg:flex-row">
      <Sidebar summary={summary} />
      <main className="min-w-0 flex-1 p-5 lg:p-7">{children}</main>
    </div>
  );
}
