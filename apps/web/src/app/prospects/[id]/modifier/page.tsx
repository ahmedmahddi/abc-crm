import { ProtectedRoute } from "@/components/auth/role-gate";
import { AppShell } from "@/components/layout/app-shell";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader, PageStack } from "@/components/layout/page-section";
import { ProspectEditForm } from "@/components/prospects/prospect-form";

export default async function EditProspectPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return (
    <AppShell>
      <PageStack className="max-w-5xl">
        <Breadcrumbs items={[{ href: "/prospects", label: "Prospects" }, { href: `/prospects/${id}`, label: "Fiche" }, { label: "Modifier" }]} />
        <PageHeader eyebrow="Mise a jour" title="Modifier le prospect" />
        <ProtectedRoute allowedRoles={["ADMIN", "RESPONSABLE"]}>
          <ProspectEditForm id={id} />
        </ProtectedRoute>
      </PageStack>
    </AppShell>
  );
}
