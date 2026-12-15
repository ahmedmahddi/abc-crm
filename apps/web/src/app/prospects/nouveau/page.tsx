import { ProtectedRoute } from "@/components/auth/role-gate";
import { AppShell } from "@/components/layout/app-shell";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader, PageStack } from "@/components/layout/page-section";
import { ProspectCreateForm } from "@/components/prospects/prospect-form";

export default function NewProspectPage() {
  return (
    <AppShell>
      <PageStack className="max-w-5xl">
        <Breadcrumbs items={[{ href: "/prospects", label: "Prospects" }, { label: "Nouveau prospect" }]} />
        <PageHeader eyebrow="Nouveau dossier" title="Creer un prospect" description="Saisissez ce que vous savez deja : aucun champ n'est obligatoire." />
        <ProtectedRoute allowedRoles={["ADMIN", "RESPONSABLE"]}>
          <ProspectCreateForm />
        </ProtectedRoute>
      </PageStack>
    </AppShell>
  );
}
