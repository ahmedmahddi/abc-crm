"use client";

import { useQuery } from "@tanstack/react-query";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { prospectName } from "@/components/prospects/prospect-types";
import { apiFetch } from "@/lib/api";

type Option = { id: string; companyName: string | null };
type ListResponse = { data: Option[] };

/** One select for "who is this mission for": an active client or an active prospect. */
export function MissionPartySelect({
  clientId,
  prospectId,
  error,
  onChange,
}: Readonly<{
  clientId?: string | undefined;
  prospectId?: string | undefined;
  error?: string | undefined;
  onChange: (party: { clientId: string; prospectId: string }) => void;
}>) {
  const clients = useQuery({
    queryKey: ["clients", "active-options"],
    queryFn: () => apiFetch<ListResponse>("/clients?status=ACTIVE&page=1&perPage=100"),
  });
  const prospects = useQuery({
    queryKey: ["prospects", "active-options"],
    queryFn: () => apiFetch<ListResponse>("/prospects?status=ACTIVE&page=1&perPage=100&sortBy=companyName&sortDir=asc"),
  });
  const value = clientId ? `client:${clientId}` : prospectId ? `prospect:${prospectId}` : "";

  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor="missionParty">Client ou prospect</FieldLabel>
      <select
        aria-invalid={Boolean(error)}
        className="h-11 rounded-md border bg-white px-3 text-sm"
        id="missionParty"
        onChange={(event) => {
          const [kind, id = ""] = event.target.value.split(":");
          onChange({ clientId: kind === "client" ? id : "", prospectId: kind === "prospect" ? id : "" });
        }}
        value={value}
      >
        <option value="">{clients.isPending || prospects.isPending ? "Chargement..." : "Selectionner un client ou un prospect"}</option>
        <optgroup label="Clients">
          {clients.data?.data.map((client) => (
            <option key={client.id} value={`client:${client.id}`}>{client.companyName}</option>
          ))}
        </optgroup>
        <optgroup label="Prospects">
          {prospects.data?.data.map((prospect) => (
            <option key={prospect.id} value={`prospect:${prospect.id}`}>{prospectName(prospect)}</option>
          ))}
        </optgroup>
      </select>
      {error ? <FieldError>{error}</FieldError> : null}
      {clients.isError || prospects.isError ? <FieldError>Impossible de charger les clients et prospects.</FieldError> : null}
    </Field>
  );
}
