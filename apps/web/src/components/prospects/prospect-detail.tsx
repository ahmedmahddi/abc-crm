"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PROSPECT_STATUS_LABELS } from "@abc/shared";
import { Archive, ArchiveRestore, CalendarPlus, Edit, UserRoundCheck } from "lucide-react";
import { RoleGate } from "@/components/auth/role-gate";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader, PagePanel, PageStack, SectionHeader } from "@/components/layout/page-section";
import { prospectName, type ProspectDetail as ProspectDetailRecord } from "@/components/prospects/prospect-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch, ApiError } from "@/lib/api";

const dateTime = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

export function ProspectDetail({ id }: Readonly<{ id: string }>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const query = useQuery({ queryKey: ["prospects", id], queryFn: () => apiFetch<{ data: ProspectDetailRecord }>(`/prospects/${id}`) });
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["prospects"] });
  };
  const statusMutation = useMutation({
    mutationFn: (action: "archive" | "restore") => apiFetch(`/prospects/${id}/${action}`, { method: "POST" }),
    onSuccess: invalidate,
  });
  const convertMutation = useMutation({
    mutationFn: (version: number) =>
      apiFetch<{ data: { clientId: string } }>(`/prospects/${id}/convert`, { method: "POST", body: JSON.stringify({ version }) }),
    onSuccess: (result) => {
      router.push(`/clients/${result.data.clientId}`);
      void Promise.all(["prospects", "clients", "missions"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    },
  });

  if (query.isPending) {
    return (
      <PageStack aria-label="Chargement du prospect" role="status">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 border" />
        <Skeleton className="h-64 border" />
      </PageStack>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-md border border-danger/30 bg-white px-4 py-3" role="alert">
        <p className="text-sm font-medium">{query.error instanceof ApiError && query.error.status === 404 ? "Ce prospect n'existe pas." : "Impossible de charger ce prospect."}</p>
        <Button onClick={() => void query.refetch()} size="sm" type="button" variant="outline">Reessayer</Button>
      </div>
    );
  }

  const prospect = query.data.data;
  const isActive = prospect.status === "ACTIVE";
  const mutationError = statusMutation.error ?? convertMutation.error;

  return (
    <PageStack>
      <Breadcrumbs items={[{ href: "/prospects", label: "Prospects" }, { label: prospectName(prospect) }]} />
      <PageHeader
        actions={
          <RoleGate allowedRoles={["ADMIN", "RESPONSABLE"]}>
            <div className="flex flex-wrap gap-2">
              {isActive ? (
                <>
                  <Button asChild size="sm">
                    <Link href={`/missions/nouvelle?prospectId=${prospect.id}`}><CalendarPlus aria-hidden="true" />Planifier une mission</Link>
                  </Button>
                  <Button onClick={() => setConfirmOpen(true)} size="sm" type="button" variant="outline">
                    <UserRoundCheck aria-hidden="true" />Convertir en client
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/prospects/${prospect.id}/modifier`}><Edit aria-hidden="true" />Modifier</Link>
                  </Button>
                  <Button disabled={statusMutation.isPending} onClick={() => statusMutation.mutate("archive")} size="sm" type="button" variant="danger">
                    <Archive aria-hidden="true" />Archiver
                  </Button>
                </>
              ) : null}
              {prospect.status === "ARCHIVED" ? (
                <Button disabled={statusMutation.isPending} onClick={() => statusMutation.mutate("restore")} size="sm" type="button" variant="outline">
                  <ArchiveRestore aria-hidden="true" />Restaurer
                </Button>
              ) : null}
            </div>
          </RoleGate>
        }
        eyebrow="Prospect"
        title={prospectName(prospect)}
        {...(prospect.activitySector || prospect.zone ? { description: [prospect.activitySector, prospect.zone].filter(Boolean).join(" - ") } : {})}
      />

      {prospect.status === "CONVERTED" && prospect.convertedClient ? (
        <p className="rounded-md border border-brand-200 bg-brand-50 px-4 py-3 text-sm">
          Converti en client le {prospect.convertedAt ? new Date(prospect.convertedAt).toLocaleDateString("fr-FR") : "-"} :{" "}
          <Link className="font-semibold text-brand-700 hover:underline" href={`/clients/${prospect.convertedClient.id}`}>{prospect.convertedClient.companyName}</Link>
        </p>
      ) : null}
      {mutationError ? (
        <p className="border-l-2 border-danger pl-3 text-sm text-danger" role="alert">
          {mutationError instanceof ApiError ? mutationError.message : "L'operation a echoue. Reessayez."}
        </p>
      ) : null}

      <PagePanel as="section">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Statut"><Badge>{PROSPECT_STATUS_LABELS[prospect.status]}</Badge></Detail>
          <Detail label="Matricule fiscal">{prospect.fiscalNumber}</Detail>
          <Detail label="Adresse">{prospect.address}</Detail>
          <Detail label="Domaine d'application">{prospect.applicationDomain}</Detail>
          <Detail label="Interlocuteur">{[prospect.contactName, prospect.contactPosition].filter(Boolean).join(" - ")}</Detail>
          <Detail label="Telephone">{prospect.contactPhone ? <a className="text-brand-700 hover:underline" href={`tel:${prospect.contactPhone}`}>{prospect.contactPhone}</a> : null}</Detail>
          <Detail label="Email">{prospect.contactEmail ? <a className="text-brand-700 hover:underline" href={`mailto:${prospect.contactEmail}`}>{prospect.contactEmail}</a> : null}</Detail>
          <Detail label="Notes">{prospect.notes}</Detail>
        </dl>
      </PagePanel>

      <PagePanel as="section" className="flex flex-col gap-4" aria-labelledby="prospect-missions-title">
        <SectionHeader
          count={`${prospect.missions.length} mission${prospect.missions.length > 1 ? "s" : ""}`}
          id="prospect-missions-title"
          title="Missions"
          description="Missions planifiees pour ce prospect. Elles passent au client lors de la conversion."
        />
        {prospect.missions.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-8 text-center">
            <CalendarPlus className="size-5 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">Aucune mission pour ce prospect</p>
            {isActive ? (
              <RoleGate allowedRoles={["ADMIN", "RESPONSABLE"]}>
                <Button asChild size="sm"><Link href={`/missions/nouvelle?prospectId=${prospect.id}`}>Planifier une mission</Link></Button>
              </RoleGate>
            ) : null}
          </div>
        ) : (
          <ul className="divide-y rounded-md border bg-white">
            {prospect.missions.map((mission) => (
              <li className="flex items-center justify-between gap-3 px-4 py-3" key={mission.id}>
                <div className="min-w-0">
                  <Link className="text-sm font-semibold text-brand-700 hover:underline" href={`/missions/${mission.id}`}>{mission.title}</Link>
                  <p className="mt-1 text-xs text-muted-foreground">{dateTime.format(new Date(mission.startDateTime))}</p>
                </div>
                <Badge>{mission.status === "PLANNED" ? "Planifiee" : mission.status === "DONE" ? "Realisee" : "Annulee"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </PagePanel>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convertir en client ?</DialogTitle>
            <DialogDescription>
              Un client sera cree a partir de cette fiche et {prospect.missions.length > 0 ? `ses ${prospect.missions.length} mission(s) lui seront rattachees` : "vous serez redirige vers sa fiche"}. Le prospect restera consultable avec le statut converti.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Annuler</Button></DialogClose>
            <Button
              disabled={convertMutation.isPending}
              onClick={() => {
                setConfirmOpen(false);
                convertMutation.mutate(prospect.version);
              }}
              type="button"
            >
              {convertMutation.isPending ? "Conversion..." : "Convertir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageStack>
  );
}

function Detail({ label, children }: Readonly<{ label: string; children: React.ReactNode }>) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 whitespace-pre-line font-medium">{children || <span className="font-normal text-muted-foreground">Non renseigne</span>}</dd>
    </div>
  );
}
