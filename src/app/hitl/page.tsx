import { AppShell } from "@/components/layout/app-shell";
import { HitlCockpitClient } from "@/components/hitl/hitl-cockpit-client";
import { getMatchingDetails } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HitlPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const params = await searchParams;
  const initialId = params.id ? Number(params.id) : undefined;
  const records = getMatchingDetails();

  return (
    <AppShell>
      <HitlCockpitClient records={records} initialId={initialId} />
    </AppShell>
  );
}
