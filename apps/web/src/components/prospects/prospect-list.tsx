"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { PROSPECT_STATUS_LABELS, type ProspectStatus } from "@abc/shared";
import { ArrowDown, ArrowUp, Download, Edit, Eye, Search, UserRoundSearch } from "lucide-react";
import { RoleGate } from "@/components/auth/role-gate";
import { FilterBar, FilterField, PagePanel, RecordList, SectionHeader } from "@/components/layout/page-section";
import { useAuth } from "@/components/providers/auth-provider";
import { prospectName, type ProspectSummary } from "@/components/prospects/prospect-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { API_URL, apiFetch } from "@/lib/api";

type SortBy = "companyName" | "activitySector" | "createdAt";
type SortDir = "asc" | "desc";
type PageSize = 20 | 50 | 100;
type StatusFilter = ProspectStatus | "ALL";

type ProspectListResponse = {
  data: Array<ProspectSummary & { missionCount: number }>;
  meta: { page: number; perPage: number; total: number; totalPages: number };
};

const pageSizes: PageSize[] = [20, 50, 100];
const sortableColumns: Array<{ label: string; value: SortBy }> = [
  { label: "Date de creation", value: "createdAt" },
  { label: "Entreprise", value: "companyName" },
  { label: "Secteur", value: "activitySector" },
];
const statusOptions: Array<{ label: string; value: StatusFilter }> = [
  { label: "Actifs", value: "ACTIVE" },
  { label: "Convertis", value: "CONVERTED" },
  { label: "Archives", value: "ARCHIVED" },
  { label: "Tous", value: "ALL" },
];
const selectClassName = "h-11 rounded-md border bg-white px-3 text-sm font-medium normal-case tracking-normal text-foreground";

export function ProspectList() {
  const { canManageOperations } = useAuth();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ACTIVE");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<PageSize>(20);
  const [sortBy, setSortBy] = useState<SortBy>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search.trim());
  const filters = { q: deferredSearch, status, sortBy, sortDir };

  const query = useQuery({
    queryKey: ["prospects", deferredSearch, status, page, perPage, sortBy, sortDir],
    queryFn: () =>
      apiFetch<ProspectListResponse>(`/prospects?${new URLSearchParams({ ...filters, page: String(page), perPage: String(perPage) })}`),
  });
  const records = query.data?.data ?? [];
  const meta = query.data?.meta;

  const updateSort = (nextSortBy: SortBy) => {
    setPage(1);
    if (sortBy === nextSortBy) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(nextSortBy);
    setSortDir("asc");
  };

  return (
    <PagePanel as="section" className="flex flex-col gap-4" aria-labelledby="prospect-list-title">
      <SectionHeader
        actions={
          <Button
            disabled={isExporting}
            onClick={() => void exportProspects(filters, setIsExporting, setExportError)}
            size="sm"
            type="button"
            variant="outline"
          >
            <Download data-icon="inline-start" />
            {isExporting ? "Export..." : "Exporter CSV"}
          </Button>
        }
        count={meta ? `${meta.total} prospect${meta.total > 1 ? "s" : ""}` : undefined}
        description="Entreprises a convaincre, avec leurs missions de prospection."
        id="prospect-list-title"
        title="Prospects"
      />

      <FilterBar className="lg:grid-cols-[minmax(0,1fr)_10rem_10rem_12rem]">
        <FilterField className="relative">
          <span>Recherche</span>
          <Search className="pointer-events-none absolute left-3 top-9 size-4 text-muted-foreground" aria-hidden="true" />
          <Input
            className="pl-10"
            onChange={(event) => {
              setPage(1);
              setSearch(event.target.value);
            }}
            placeholder="Entreprise, contact ou secteur"
            type="search"
            value={search}
          />
        </FilterField>
        <FilterField>
          Statut
          <select
            className={selectClassName}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value as StatusFilter);
            }}
            value={status}
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </FilterField>
        <FilterField>
          Par page
          <select
            className={selectClassName}
            onChange={(event) => {
              setPage(1);
              setPerPage(Number(event.target.value) as PageSize);
            }}
            value={String(perPage)}
          >
            {pageSizes.map((size) => (
              <option key={size} value={size}>{size} lignes</option>
            ))}
          </select>
        </FilterField>
        <FilterField className="md:hidden">
          Tri
          <select
            className={selectClassName}
            onChange={(event) => {
              setPage(1);
              setSortBy(event.target.value as SortBy);
            }}
            value={sortBy}
          >
            {sortableColumns.map((column) => (
              <option key={column.value} value={column.value}>{column.label}</option>
            ))}
          </select>
        </FilterField>
      </FilterBar>

      {exportError ? <p className="border-l-2 border-danger pl-3 text-sm text-danger" role="alert">{exportError}</p> : null}
      {query.isPending ? (
        <div className="flex flex-col gap-2" aria-label="Chargement des prospects" role="status">
          {[0, 1, 2].map((index) => (
            <Skeleton className="h-20 border" key={index} />
          ))}
        </div>
      ) : null}
      {query.isError ? (
        <div className="flex flex-col items-start gap-3 rounded-md border border-danger/30 bg-white px-4 py-3" role="alert">
          <p className="text-sm font-medium">Impossible de charger les prospects</p>
          <Button onClick={() => void query.refetch()} size="sm" type="button" variant="outline">Reessayer</Button>
        </div>
      ) : null}
      {!query.isPending && !query.isError && records.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-10 text-center">
          <UserRoundSearch className="size-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">{deferredSearch ? "Aucun prospect ne correspond a la recherche" : "Aucun prospect a afficher"}</p>
          <RoleGate allowedRoles={["ADMIN", "RESPONSABLE"]}>
            <Button asChild size="sm"><Link href="/prospects/nouveau">Nouveau prospect</Link></Button>
          </RoleGate>
        </div>
      ) : null}
      {records.length > 0 ? (
        <>
          <RecordList className="md:hidden">
            {records.map((record) => (
              <article className="flex flex-col gap-2 rounded-md border bg-white p-4 shadow-sm" key={record.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">{prospectName(record)}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{[record.contactName, record.contactPhone].filter(Boolean).join(" - ") || "Aucun contact"}</p>
                  </div>
                  <Badge>{PROSPECT_STATUS_LABELS[record.status]}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{record.missionCount} mission{record.missionCount > 1 ? "s" : ""}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button asChild size="sm" variant="outline"><Link href={`/prospects/${record.id}`}><Eye aria-hidden="true" />Ouvrir</Link></Button>
                  {canManageOperations && record.status === "ACTIVE" ? (
                    <Button asChild size="sm" variant="outline"><Link href={`/prospects/${record.id}/modifier`}><Edit aria-hidden="true" />Modifier</Link></Button>
                  ) : null}
                </div>
              </article>
            ))}
          </RecordList>
          <div className="hidden overflow-x-auto rounded-md border bg-white md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <SortableHeader activeSort={sortBy} label="Entreprise" sortDir={sortDir} value="companyName" onSort={updateSort} />
                  <SortableHeader activeSort={sortBy} label="Secteur" sortDir={sortDir} value="activitySector" onSort={updateSort} />
                  <th className="px-4 py-3 font-semibold" scope="col">Contact</th>
                  <th className="px-4 py-3 font-semibold" scope="col">Missions</th>
                  <th className="px-4 py-3 font-semibold" scope="col">Statut</th>
                  <SortableHeader activeSort={sortBy} label="Cree le" sortDir={sortDir} value="createdAt" onSort={updateSort} />
                  <th className="px-4 py-3 text-right font-semibold" scope="col">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {records.map((record) => (
                  <tr className="bg-white transition-colors hover:bg-brand-50/50" key={record.id}>
                    <td className="px-4 py-3 font-medium">
                      <Link className="hover:text-brand-700 hover:underline" href={`/prospects/${record.id}`}>{prospectName(record)}</Link>
                    </td>
                    <td className="px-4 py-3">{record.activitySector ?? "-"}</td>
                    <td className="px-4 py-3">{[record.contactName, record.contactPhone ?? record.contactEmail].filter(Boolean).join(" - ") || "-"}</td>
                    <td className="px-4 py-3">{record.missionCount}</td>
                    <td className="px-4 py-3"><Badge>{PROSPECT_STATUS_LABELS[record.status]}</Badge></td>
                    <td className="px-4 py-3">{new Date(record.createdAt).toLocaleDateString("fr-FR")}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button asChild size="sm" variant="outline"><Link href={`/prospects/${record.id}`}>Ouvrir</Link></Button>
                        {canManageOperations && record.status === "ACTIVE" ? (
                          <Button asChild size="sm" variant="outline"><Link href={`/prospects/${record.id}/modifier`}>Modifier</Link></Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {meta ? (
        <nav className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between" aria-label="Pagination des prospects">
          <p className="text-xs text-muted-foreground">
            {meta.total === 0 ? 0 : (meta.page - 1) * meta.perPage + 1}-{Math.min(meta.page * meta.perPage, meta.total)} sur {meta.total} prospects
          </p>
          <div className="flex gap-2">
            <Button disabled={page <= 1} onClick={() => setPage(page - 1)} type="button" variant="outline">Precedent</Button>
            <Button disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)} type="button" variant="outline">Suivant</Button>
          </div>
        </nav>
      ) : null}
    </PagePanel>
  );
}

function SortableHeader({
  activeSort,
  label,
  sortDir,
  value,
  onSort,
}: Readonly<{ activeSort: SortBy; label: string; sortDir: SortDir; value: SortBy; onSort: (sortBy: SortBy) => void }>) {
  const active = activeSort === value;
  return (
    <th className="px-4 py-3 font-semibold" scope="col" aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
      <button className="inline-flex min-h-10 items-center gap-1 rounded-sm text-left hover:text-brand-700" onClick={() => onSort(value)} type="button">
        {label}
        {active ? (sortDir === "asc" ? <ArrowUp className="size-3" aria-hidden="true" /> : <ArrowDown className="size-3" aria-hidden="true" />) : null}
      </button>
    </th>
  );
}

async function exportProspects(
  filters: { q: string; status: StatusFilter; sortBy: SortBy; sortDir: SortDir },
  setIsExporting: (value: boolean) => void,
  setExportError: (value: string | null) => void,
) {
  setIsExporting(true);
  setExportError(null);
  try {
    const response = await fetch(`${API_URL}/prospects/export.csv?${new URLSearchParams(filters)}`, { credentials: "include" });
    if (!response.ok) throw new Error("Export impossible");
    const url = URL.createObjectURL(await response.blob());
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `prospects-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  } catch {
    setExportError("Impossible d'exporter les prospects pour le moment.");
  } finally {
    setIsExporting(false);
  }
}
