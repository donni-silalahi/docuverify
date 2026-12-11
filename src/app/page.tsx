import { AppShell } from "@/components/layout/app-shell";
import { OverviewClient } from "@/components/overview/overview-client";
import { getOverviewData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const data = getOverviewData();

  return (
    <AppShell>
      <OverviewClient
        summary={data.summary}
        kpis={data.kpis}
        queue={data.queue}
        contracts={data.contracts}
        settings={data.settings}
      />
    </AppShell>
  );
}
