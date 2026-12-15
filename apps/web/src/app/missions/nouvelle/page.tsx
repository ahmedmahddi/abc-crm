import { AppShell } from "@/components/layout/app-shell";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader, PageStack } from "@/components/layout/page-section";
import { MissionCreateForm } from "@/components/missions/mission-create-form";
import { ProtectedRoute } from "@/components/auth/role-gate";

export default async function NewMissionPage({ searchParams }: Readonly<{ searchParams: Promise<{ prospectId?: string }> }>) {
  const { prospectId } = await searchParams;
  return (
    <AppShell>
      <PageStack className="max-w-5xl">
        <Breadcrumbs items={[{ href: "/calendar", label: "Calendrier" }, { label: "Nouvelle mission" }]} />
        <PageHeader
          eyebrow="Planning terrain"
          title="Creer une mission"
          description="Preparez l'intervention terrain et affectez les consultants responsables."
        />
        <ProtectedRoute allowedRoles={["ADMIN", "RESPONSABLE"]}>
          <MissionCreateForm initialProspectId={prospectId} />
        </ProtectedRoute>
      </PageStack>
    </AppShell>
  );
}
