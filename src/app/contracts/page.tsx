import { AppShell } from "@/components/layout/app-shell";
import { ContractsClient } from "@/components/contracts/contracts-client";
import { getContractsWithVendors, getVendors } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function ContractsPage() {
  const contracts = getContractsWithVendors();
  const vendors = getVendors();

  return (
    <AppShell>
      <ContractsClient contracts={contracts} vendors={vendors} />
    </AppShell>
  );
}
