"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import {
  MISSION_TYPE_LABELS,
  MISSION_TYPE_OPTIONS,
  missionUpdateSchema,
  type MissionType,
  type MissionTypeOption,
  type MissionUpdateInput,
} from "@abc/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { MissionPartySelect } from "@/components/missions/mission-party-select";
import { apiFetch, ApiError } from "@/lib/api";
import { enqueueOfflineMutation, isQueuedOfflineResult, shouldQueueOffline } from "@/lib/offline/outbox";
import type { QueuedOfflineResult } from "@/lib/offline/outbox";

type Consultant = { id: string; fullName: string; email: string };
type ListResponse<T> = { data: T[] };
type MissionResponse = {
  data: {
    id: string;
    client: { id: string } | null;
    prospect: { id: string } | null;
    consultants: Array<{ id: string; role: "RESPONSABLE" | "PARTICIPANT" }>;
    title: string;
    missionType: MissionType;
    missionTypeOtherLabel: string | null;
    missionMode: "ONLINE" | "PRESENTIELLE";
    startDateTime: string;
    endDateTime: string;
    location: string | null;
    description: string | null;
    status: "PLANNED" | "DONE" | "CANCELLED";
    version: number;
  };
};

export function MissionEditForm({ missionId }: Readonly<{ missionId: string }>) {
  const mission = useQuery({
    queryKey: ["missions", missionId],
    queryFn: () => apiFetch<MissionResponse>(`/missions/${missionId}`),
  });

  if (mission.isPending) return <Skeleton className="h-96 border" />;
  if (mission.isError) {
    return (
      <p className="border-l-2 border-danger pl-3 text-sm text-danger" role="alert">
        Impossible de charger cette mission.
      </p>
    );
  }

  return <LoadedMissionEditForm mission={mission.data.data} />;
}

function LoadedMissionEditForm({ mission }: Readonly<{ mission: MissionResponse["data"] }>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const consultants = useQuery({
    queryKey: ["consultants", "active-options"],
    queryFn: () => apiFetch<ListResponse<Consultant>>("/consultants?status=ACTIVE&page=1&perPage=100"),
  });
  const form = useForm<z.input<typeof missionUpdateSchema>, unknown, MissionUpdateInput>({
    defaultValues: {
      clientId: mission.client?.id ?? "",
      prospectId: mission.prospect?.id ?? "",
      consultantAssignments: mission.consultants.map(({ id, role }) => ({ consultantId: id, role })),
      description: mission.description ?? "",
      endDateTime: toDateTimeLocalValue(mission.endDateTime),
      location: mission.location ?? "",
      missionMode: mission.missionMode,
      missionType: normalizeEditableMissionType(mission.missionType),
      missionTypeOtherLabel: mission.missionTypeOtherLabel ?? "",
      startDateTime: toDateTimeLocalValue(mission.startDateTime),
      status: mission.status,
      title: mission.title,
      version: mission.version,
    },
    resolver: zodResolver(missionUpdateSchema),
  });
  const consultantAssignments = form.watch("consultantAssignments") ?? [];
  const missionType = form.watch("missionType");
  const mutation = useMutation({
    mutationFn: (input: MissionUpdateInput): Promise<Record<string, unknown> | QueuedOfflineResult> => {
      if (shouldQueueOffline()) {
        return enqueueOfflineMutation({
          baseVersion: mission.version,
          entityId: mission.id,
          entityType: "MISSION",
          operation: "UPDATE",
          payload: input,
        });
      }

      return apiFetch<Record<string, unknown>>(`/missions/${mission.id}`, { method: "PATCH", body: JSON.stringify(input) });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["missions"] }),
        queryClient.invalidateQueries({ queryKey: ["missions", mission.id] }),
      ]);
      router.push(isQueuedOfflineResult(result) ? "/sync?queued=mission" : `/missions/${mission.id}`);
    },
  });
  const submit = form.handleSubmit((values) => {
    // The update schema allows omitting the party; in this form an empty choice is an error.
    if (!values.clientId && !values.prospectId) {
      form.setError("clientId", { message: "Selectionnez un client ou un prospect" });
      return;
    }
    mutation.mutate(values);
  });

  return (
    <form className="flex flex-col gap-5" onSubmit={(event) => void submit(event)}>
      <Card>
        <CardHeader>
          <CardTitle>Cadre de la mission</CardTitle>
          <CardDescription>Modifiez le client, le type et le mode visibles dans le calendrier.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={Boolean(form.formState.errors.title)}>
              <FieldLabel htmlFor="title">Objet de la mission</FieldLabel>
              <Input id="title" aria-invalid={Boolean(form.formState.errors.title)} {...form.register("title")} />
              {form.formState.errors.title ? <FieldError>Indiquez un objet precis.</FieldError> : null}
            </Field>
            <MissionPartySelect
              clientId={form.watch("clientId")}
              error={form.formState.errors.clientId?.message}
              onChange={({ clientId, prospectId }) => {
                form.setValue("clientId", clientId, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
                form.setValue("prospectId", prospectId, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
                // Audit externe needs a client record, so it is not offered for prospects.
                if (prospectId && form.getValues("missionType") === "AUDIT_EXTERNE") form.setValue("missionType", "AUDIT_INTERNE");
              }}
              prospectId={form.watch("prospectId")}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="missionType">Type</FieldLabel>
                <select className="h-11 rounded-md border bg-white px-3 text-sm" id="missionType" {...form.register("missionType")}>
                  {MISSION_TYPE_OPTIONS.filter((type) => type !== "AUDIT_EXTERNE" || !form.watch("prospectId")).map((type) => (
                    <option key={type} value={type}>
                      {MISSION_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field>
                <FieldLabel htmlFor="missionMode">Mode</FieldLabel>
                <select className="h-11 rounded-md border bg-white px-3 text-sm" id="missionMode" {...form.register("missionMode")}>
                  <option value="PRESENTIELLE">Presentielle</option>
                  <option value="ONLINE">En ligne</option>
                </select>
              </Field>
              <Field>
                <FieldLabel htmlFor="status">Statut</FieldLabel>
                <select className="h-11 rounded-md border bg-white px-3 text-sm" id="status" {...form.register("status")}>
                  <option value="PLANNED">Planifiee</option>
                  <option value="DONE">Terminee</option>
                  <option value="CANCELLED">Annulee</option>
                </select>
              </Field>
            </div>
            {missionType === "AUTRE" ? (
              <Field data-invalid={Boolean(form.formState.errors.missionTypeOtherLabel)}>
                <FieldLabel htmlFor="missionTypeOtherLabel">Type personnalise *</FieldLabel>
                <Input id="missionTypeOtherLabel" aria-invalid={Boolean(form.formState.errors.missionTypeOtherLabel)} {...form.register("missionTypeOtherLabel")} />
                {form.formState.errors.missionTypeOtherLabel ? <FieldError>Precisez le type de mission.</FieldError> : null}
              </Field>
            ) : null}
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Planification terrain</CardTitle>
          <CardDescription>Ces horaires alimentent la vue semaine et la vue mois mobile.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={Boolean(form.formState.errors.startDateTime)}>
                <FieldLabel htmlFor="startDateTime">Debut</FieldLabel>
                <Input id="startDateTime" type="datetime-local" aria-invalid={Boolean(form.formState.errors.startDateTime)} {...form.register("startDateTime")} />
              </Field>
              <Field data-invalid={Boolean(form.formState.errors.endDateTime)}>
                <FieldLabel htmlFor="endDateTime">Fin</FieldLabel>
                <Input id="endDateTime" type="datetime-local" aria-invalid={Boolean(form.formState.errors.endDateTime)} {...form.register("endDateTime")} />
                {form.formState.errors.endDateTime ? <FieldError>La fin doit suivre le debut.</FieldError> : null}
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="location">Lieu ou lien de reunion</FieldLabel>
              <Input id="location" {...form.register("location")} />
              <FieldDescription>Adresse client, salle ou lien de visioconference.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="description">Consignes</FieldLabel>
              <Textarea id="description" {...form.register("description")} />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Equipe affectee</CardTitle>
          <CardDescription>Choisissez les consultants et leur responsabilite dans cette mission.</CardDescription>
        </CardHeader>
        <CardContent>
          {consultants.isPending ? <p className="text-sm text-muted-foreground">Chargement des consultants...</p> : null}
          <div className="grid gap-2 sm:grid-cols-2">
            {consultants.data?.data.map((consultant) => {
              const assignment = consultantAssignments.find((item) => item.consultantId === consultant.id);
              return (
                <div className="flex min-h-14 flex-col gap-2 rounded-md border bg-white px-3 py-2 text-sm" key={consultant.id}>
                  <label className="flex items-center gap-3">
                    <input className="size-4 accent-brand-700" type="checkbox" checked={Boolean(assignment)} onChange={(event) => toggleConsultantAssignment(form, consultant.id, event.target.checked)} />
                    <span>
                      <span className="block font-medium">{consultant.fullName}</span>
                      <span className="block text-xs text-muted-foreground">{consultant.email}</span>
                    </span>
                  </label>
                  {assignment ? (
                    <select className="h-10 rounded-md border bg-white px-3 text-sm" value={assignment.role} onChange={(event) => updateConsultantRole(form, consultant.id, event.target.value as "RESPONSABLE" | "PARTICIPANT")}>
                      <option value="RESPONSABLE">Responsable</option>
                      <option value="PARTICIPANT">Participant</option>
                    </select>
                  ) : null}
                </div>
              );
            })}
          </div>
          {form.formState.errors.consultantAssignments ? <FieldError className="mt-2">Selectionnez au moins un consultant responsable.</FieldError> : null}
        </CardContent>
      </Card>

      {consultants.isError ? (
        <p className="border-l-2 border-danger pl-3 text-sm text-danger" role="alert">
          Impossible de charger les options de planification.
        </p>
      ) : null}
      {mutation.isError ? (
        <p className="border-l-2 border-danger pl-3 text-sm text-danger" role="alert">
          {mutation.error instanceof ApiError ? mutation.error.message : "Impossible d'enregistrer la mission."}
        </p>
      ) : null}
      <div className="sticky bottom-16 z-20 flex justify-end gap-3 rounded-lg border bg-white/95 p-3 shadow-md backdrop-blur lg:bottom-0">
        <Button asChild variant="outline">
          <Link href={`/missions/${mission.id}`}>Annuler</Link>
        </Button>
        <Button disabled={mutation.isPending || consultants.isError} type="submit">
          {mutation.isPending ? "Enregistrement..." : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}

type MissionEditFormApi = ReturnType<typeof useForm<z.input<typeof missionUpdateSchema>, unknown, MissionUpdateInput>>;

function toggleConsultantAssignment(form: MissionEditFormApi, consultantId: string, checked: boolean) {
  const current = form.getValues("consultantAssignments") ?? [];
  if (checked) {
    form.setValue(
      "consultantAssignments",
      [
        ...current,
        {
          consultantId,
          role: current.some((assignment) => assignment.role === "RESPONSABLE") ? "PARTICIPANT" : "RESPONSABLE",
        },
      ],
      { shouldDirty: true, shouldValidate: true },
    );
    return;
  }
  form.setValue(
    "consultantAssignments",
    current.filter((assignment) => assignment.consultantId !== consultantId),
    { shouldDirty: true, shouldValidate: true },
  );
}

function updateConsultantRole(form: MissionEditFormApi, consultantId: string, role: "RESPONSABLE" | "PARTICIPANT") {
  form.setValue(
    "consultantAssignments",
    (form.getValues("consultantAssignments") ?? []).map((assignment) =>
      assignment.consultantId === consultantId ? { ...assignment, role } : assignment,
    ),
    { shouldDirty: true, shouldValidate: true },
  );
}

function toDateTimeLocalValue(value: string) {
  const date = new Date(value);
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return offsetDate.toISOString().slice(0, 16);
}

function normalizeEditableMissionType(missionType: MissionType): MissionTypeOption {
  return missionType === "AUDIT" ? "AUDIT_INTERNE" : missionType;
}
