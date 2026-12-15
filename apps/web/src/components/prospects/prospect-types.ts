import type { ProspectStatus } from "@abc/shared";

export type ProspectSummary = {
  id: string;
  companyName: string | null;
  fiscalNumber: string | null;
  address: string | null;
  zone: string | null;
  activitySector: string | null;
  applicationDomain: string | null;
  contactName: string | null;
  contactPosition: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  notes: string | null;
  color: string;
  status: ProspectStatus;
  version: number;
  createdAt: string;
};

export type ProspectDetail = ProspectSummary & {
  convertedAt: string | null;
  convertedClient: { id: string; companyName: string } | null;
  missions: Array<{ id: string; title: string; startDateTime: string; endDateTime: string; status: "PLANNED" | "DONE" | "CANCELLED" }>;
};

export function prospectName(prospect: { companyName: string | null }) {
  return prospect.companyName?.trim() || "Prospect sans nom";
}

/** Display name of the party a mission is for: its client, or its prospect labelled as such. */
export function missionPartyLabel(mission: { client?: { companyName: string } | null; prospect?: { companyName: string | null } | null }) {
  return mission.client?.companyName ?? `${prospectName(mission.prospect ?? { companyName: null })} (prospect)`;
}
