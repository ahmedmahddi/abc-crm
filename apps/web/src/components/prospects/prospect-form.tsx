"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { prospectCreateSchema, type ProspectCreateInput } from "@abc/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, ApiError } from "@/lib/api";
import type { ProspectDetail } from "@/components/prospects/prospect-types";

type FormValues = z.input<typeof prospectCreateSchema>;

const emptyValues: ProspectCreateInput = {
  companyName: "",
  fiscalNumber: "",
  address: "",
  zone: "",
  activitySector: "",
  applicationDomain: "",
  contactName: "",
  contactPosition: "",
  contactPhone: "",
  contactEmail: "",
  notes: "",
  color: "#125885",
};

export function ProspectCreateForm() {
  return <ProspectForm />;
}

export function ProspectEditForm({ id }: Readonly<{ id: string }>) {
  const query = useQuery({ queryKey: ["prospects", id], queryFn: () => apiFetch<{ data: ProspectDetail }>(`/prospects/${id}`) });
  if (query.isPending) return <Skeleton className="h-96 border" />;
  if (query.isError) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-md border border-danger/30 bg-white px-4 py-3" role="alert">
        <p className="text-sm font-medium">Impossible de charger ce prospect.</p>
        <Button onClick={() => void query.refetch()} size="sm" type="button" variant="outline">Reessayer</Button>
      </div>
    );
  }
  if (query.data.data.status === "CONVERTED") {
    return <p className="border-l-2 border-warning pl-3 text-sm" role="alert">Ce prospect a ete converti en client : modifiez plutot la fiche client.</p>;
  }
  return <ProspectForm prospect={query.data.data} />;
}

function ProspectForm({ prospect }: Readonly<{ prospect?: ProspectDetail }>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useForm<FormValues, unknown, ProspectCreateInput>({
    defaultValues: prospect ? toFormValues(prospect) : emptyValues,
    resolver: zodResolver(prospectCreateSchema),
  });
  const mutation = useMutation({
    mutationFn: (input: ProspectCreateInput) =>
      prospect
        ? apiFetch<{ data: { id: string } }>(`/prospects/${prospect.id}`, {
            method: "PATCH",
            body: JSON.stringify({ ...input, version: prospect.version }),
          })
        : apiFetch<{ data: { id: string } }>("/prospects", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["prospects"] });
      router.push(`/prospects/${result.data.id}`);
    },
  });
  const submit = form.handleSubmit((values) => mutation.mutate(values));
  const errors = form.formState.errors;

  return (
    <form className="flex flex-col gap-5" onSubmit={(event) => void submit(event)}>
      <Card>
        <CardHeader>
          <CardTitle>Entreprise</CardTitle>
          <CardDescription>Tous les champs sont facultatifs. Completez-les au fil des echanges.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="companyName">Raison sociale</FieldLabel>
              <Input id="companyName" {...form.register("companyName")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="fiscalNumber">Matricule fiscal</FieldLabel>
                <Input id="fiscalNumber" {...form.register("fiscalNumber")} />
                <FieldDescription>Repris a la conversion en client ; il doit alors etre unique.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="activitySector">Secteur d&apos;activite</FieldLabel>
                <Input id="activitySector" {...form.register("activitySector")} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="address">Adresse</FieldLabel>
              <Textarea id="address" {...form.register("address")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="zone">Zone</FieldLabel>
                <Input id="zone" placeholder="Ville, region ou zone" {...form.register("zone")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="applicationDomain">Domaine d&apos;application</FieldLabel>
                <Input id="applicationDomain" {...form.register("applicationDomain")} />
              </Field>
            </div>
            <Field data-invalid={Boolean(errors.color)}>
              <FieldLabel htmlFor="color">Couleur dans le calendrier</FieldLabel>
              <Input className="h-11 w-full max-w-32 p-1" id="color" type="color" {...form.register("color")} />
              {errors.color ? <FieldError>Choisissez une couleur valide.</FieldError> : null}
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Interlocuteur</CardTitle>
          <CardDescription>Il deviendra le premier contact cadre du client apres conversion.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="contactName">Nom complet</FieldLabel>
                <Input id="contactName" {...form.register("contactName")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="contactPosition">Fonction</FieldLabel>
                <Input id="contactPosition" {...form.register("contactPosition")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="contactPhone">Telephone</FieldLabel>
                <Input id="contactPhone" type="tel" {...form.register("contactPhone")} />
              </Field>
              <Field data-invalid={Boolean(errors.contactEmail)}>
                <FieldLabel htmlFor="contactEmail">Email</FieldLabel>
                <Input id="contactEmail" type="email" aria-invalid={Boolean(errors.contactEmail)} {...form.register("contactEmail")} />
                {errors.contactEmail ? <FieldError>Indiquez un email valide ou laissez le champ vide.</FieldError> : null}
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="notes">Notes</FieldLabel>
              <Textarea id="notes" placeholder="Besoin exprime, prochaine relance..." {...form.register("notes")} />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      {mutation.isError ? (
        <p className="border-l-2 border-danger pl-3 text-sm text-danger" role="alert">
          {mutation.error instanceof ApiError ? mutation.error.message : "Impossible d'enregistrer le prospect. Reessayez."}
        </p>
      ) : null}

      <div className="sticky bottom-16 z-20 flex items-center justify-end gap-3 rounded-lg border bg-white/95 p-3 shadow-md backdrop-blur lg:bottom-0">
        <Button asChild type="button" variant="outline">
          <Link href={prospect ? `/prospects/${prospect.id}` : "/prospects"}>Annuler</Link>
        </Button>
        <Button disabled={mutation.isPending} type="submit">
          {mutation.isPending ? "Enregistrement..." : prospect ? "Enregistrer" : "Creer le prospect"}
        </Button>
      </div>
    </form>
  );
}

function toFormValues(prospect: ProspectDetail): ProspectCreateInput {
  return {
    companyName: prospect.companyName ?? "",
    fiscalNumber: prospect.fiscalNumber ?? "",
    address: prospect.address ?? "",
    zone: prospect.zone ?? "",
    activitySector: prospect.activitySector ?? "",
    applicationDomain: prospect.applicationDomain ?? "",
    contactName: prospect.contactName ?? "",
    contactPosition: prospect.contactPosition ?? "",
    contactPhone: prospect.contactPhone ?? "",
    contactEmail: prospect.contactEmail ?? "",
    notes: prospect.notes ?? "",
    color: prospect.color,
  };
}
