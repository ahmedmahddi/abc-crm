import { AppShell } from "@/components/layout/app-shell";
import { ProspectDetail } from "@/components/prospects/prospect-detail";

export default async function ProspectDetailPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return (
    <AppShell>
      <ProspectDetail id={id} />
    </AppShell>
  );
}
