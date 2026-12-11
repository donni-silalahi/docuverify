import { AppShell } from "@/components/layout/app-shell";
import { MatchingClient } from "@/components/matching/matching-client";
import { getAppSettings, getMatchingDetails } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function MatchingPage() {
  const records = getMatchingDetails();
  const settings = getAppSettings();

  return (
    <AppShell>
      <MatchingClient records={records} settings={settings} />
    </AppShell>
  );
}
