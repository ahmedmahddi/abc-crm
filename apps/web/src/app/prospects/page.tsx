import Link from "next/link";
import { RoleGate } from "@/components/auth/role-gate";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader, PageStack } from "@/components/layout/page-section";
import { ProspectList } from "@/components/prospects/prospect-list";
import { Button } from "@/components/ui/button";

export default function ProspectsPage() {
  return (
    <AppShell>
      <PageStack>
        <PageHeader
          actions={<RoleGate allowedRoles={["ADMIN", "RESPONSABLE"]}><Button asChild><Link href="/prospects/nouveau">Nouveau prospect</Link></Button></RoleGate>}
          eyebrow="Developpement commercial"
          title="Prospects"
          description="Suivez les entreprises en cours de prospection, planifiez leurs rendez-vous et convertissez-les en clients."
        />
        <ProspectList />
      </PageStack>
    </AppShell>
  );
}
