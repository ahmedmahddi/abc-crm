import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@abc/db";
import {
  prospectConvertSchema,
  prospectCreateSchema,
  prospectListQuerySchema,
  prospectUpdateSchema,
  type ProspectCreateInput,
  type ProspectUpdateInput,
} from "@abc/shared";
import { z } from "zod";
import { createTemporaryFiscalNumber } from "../clients/clients.service";
import { PrismaService } from "../prisma/prisma.service";

const TEXT_FIELDS = [
  "companyName",
  "fiscalNumber",
  "address",
  "zone",
  "activitySector",
  "applicationDomain",
  "contactName",
  "contactPosition",
  "contactPhone",
  "contactEmail",
  "notes",
] as const;

const prospectDetailInclude = {
  convertedClient: { select: { id: true, companyName: true } },
  missions: {
    where: { archivedAt: null },
    select: { id: true, title: true, startDateTime: true, endDateTime: true, status: true },
    orderBy: { startDateTime: "desc" },
  },
} satisfies Prisma.ProspectInclude;

@Injectable()
export class ProspectsService {
  constructor(private readonly prisma: PrismaService) {}

  async findMany(query: unknown) {
    const { page, perPage, q, sortBy, sortDir, status } = parseInput(prospectListQuerySchema, query);
    const where = buildWhere(q, status);
    const [prospects, total] = await this.prisma.$transaction([
      this.prisma.prospect.findMany({
        where,
        include: { _count: { select: { missions: { where: { archivedAt: null } } } } },
        orderBy: { [sortBy]: sortDir },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.prospect.count({ where }),
    ]);
    return {
      data: prospects.map(({ _count, ...prospect }) => ({ ...prospect, missionCount: _count.missions })),
      meta: { page, perPage, total, totalPages: Math.ceil(total / perPage) },
    };
  }

  async exportCsv(query: unknown) {
    const { q, sortBy, sortDir, status } = parseInput(prospectListQuerySchema, query);
    const prospects = await this.prisma.prospect.findMany({ where: buildWhere(q, status), orderBy: { [sortBy]: sortDir } });
    const rows = [
      ["Entreprise", "Matricule fiscal", "Zone", "Adresse", "Secteur", "Contact", "Fonction", "Telephone", "Email", "Statut"],
      ...prospects.map((prospect) => [
        prospect.companyName ?? "",
        prospect.fiscalNumber ?? "",
        prospect.zone ?? "",
        prospect.address ?? "",
        prospect.activitySector ?? "",
        prospect.contactName ?? "",
        prospect.contactPosition ?? "",
        prospect.contactPhone ?? "",
        prospect.contactEmail ?? "",
        prospect.status,
      ]),
    ];
    return {
      content: `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n")}`,
      filename: `prospects-${new Date().toISOString().slice(0, 10)}.csv`,
    };
  }

  async findOne(id: string) {
    return { data: await this.getDetail(id) };
  }

  async create(body: unknown, userId: string) {
    const input = parseInput(prospectCreateSchema, body);
    const created = await this.prisma.$transaction(async (transaction) => {
      const prospect = await transaction.prospect.create({ data: { ...toTextFields(input), color: input.color } });
      await transaction.activityLog.create({
        data: {
          userId,
          action: "PROSPECT_CREATED",
          entityType: "PROSPECT",
          entityId: prospect.id,
          description: `Prospect cree: ${prospect.companyName ?? "sans nom"}`,
        },
      });
      return prospect;
    });
    return { data: await this.getDetail(created.id) };
  }

  async update(id: string, body: unknown, userId: string) {
    const input = parseInput(prospectUpdateSchema, body);
    await this.prisma.$transaction(async (transaction) => {
      const current = await transaction.prospect.findUnique({ where: { id } });
      if (!current) throw new NotFoundException("Prospect introuvable");
      if (current.status === "CONVERTED") throw new BadRequestException("Ce prospect a deja ete converti en client");
      if (current.version !== input.version) {
        throw new ConflictException("Le prospect a ete modifie depuis votre derniere consultation");
      }
      await transaction.prospect.update({
        where: { id },
        data: {
          ...toTextFields(input),
          ...(input.color !== undefined ? { color: input.color } : {}),
          version: { increment: 1 },
        },
      });
      await transaction.activityLog.create({
        data: { userId, action: "PROSPECT_UPDATED", entityType: "PROSPECT", entityId: id },
      });
    });
    return { data: await this.getDetail(id) };
  }

  async archive(id: string, userId: string) {
    return this.setStatus(id, userId, "ARCHIVED");
  }

  async restore(id: string, userId: string) {
    return this.setStatus(id, userId, "ACTIVE");
  }

  /** Creates a client from the prospect, moves its missions to that client and marks the prospect converted. */
  async convert(id: string, body: unknown, userId: string) {
    const { version } = parseInput(prospectConvertSchema, body);
    try {
      const clientId = await this.prisma.$transaction(async (transaction) => {
        const prospect = await transaction.prospect.findUnique({ where: { id } });
        if (!prospect) throw new NotFoundException("Prospect introuvable");
        if (prospect.status === "CONVERTED") throw new ConflictException("Ce prospect a deja ete converti en client");
        if (prospect.status === "ARCHIVED") throw new BadRequestException("Restaurez le prospect avant de le convertir");
        if (prospect.version !== version) {
          throw new ConflictException("Le prospect a ete modifie depuis votre derniere consultation");
        }

        const hasContact = Boolean(prospect.contactName || prospect.contactPhone || prospect.contactEmail);
        const client = await transaction.client.create({
          data: {
            companyName: prospect.companyName ?? "Client sans nom",
            fiscalNumber: prospect.fiscalNumber ?? createTemporaryFiscalNumber(),
            address: prospect.address ?? "",
            zone: prospect.zone,
            activitySector: prospect.activitySector ?? "",
            applicationDomain: prospect.applicationDomain,
            color: prospect.color,
            ...(hasContact
              ? {
                  cadreCount: 1,
                  personnel: {
                    create: {
                      fullName: prospect.contactName ?? prospect.contactEmail ?? "Contact sans nom",
                      position: prospect.contactPosition,
                      phone: prospect.contactPhone,
                      email: prospect.contactEmail,
                      type: "CADRE",
                    },
                  },
                }
              : {}),
          },
        });

        // One statement keeps the client-or-prospect CHECK constraint satisfied on every row.
        await transaction.mission.updateMany({
          where: { prospectId: id },
          data: { clientId: client.id, prospectId: null },
        });
        await transaction.prospect.update({
          where: { id },
          data: { status: "CONVERTED", convertedClientId: client.id, convertedAt: new Date(), version: { increment: 1 } },
        });
        await transaction.activityLog.create({
          data: {
            userId,
            action: "PROSPECT_CONVERTED",
            entityType: "PROSPECT",
            entityId: id,
            description: `Prospect converti en client: ${client.companyName}`,
          },
        });
        return client.id;
      });
      return { data: { clientId } };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Un client utilise deja ce matricule fiscal. Corrigez-le sur le prospect avant de convertir.");
      }
      throw error;
    }
  }

  private async setStatus(id: string, userId: string, status: "ACTIVE" | "ARCHIVED") {
    await this.prisma.$transaction(async (transaction) => {
      const current = await transaction.prospect.findUnique({ where: { id } });
      if (!current) throw new NotFoundException("Prospect introuvable");
      if (current.status === "CONVERTED") throw new BadRequestException("Ce prospect a deja ete converti en client");
      if (current.status === status) return;
      await transaction.prospect.update({
        where: { id },
        data: { status, archivedAt: status === "ARCHIVED" ? new Date() : null, version: { increment: 1 } },
      });
      await transaction.activityLog.create({
        data: {
          userId,
          action: status === "ARCHIVED" ? "PROSPECT_ARCHIVED" : "PROSPECT_RESTORED",
          entityType: "PROSPECT",
          entityId: id,
        },
      });
    });
    return { data: await this.getDetail(id) };
  }

  private async getDetail(id: string) {
    const prospect = await this.prisma.prospect.findUnique({ where: { id }, include: prospectDetailInclude });
    if (!prospect) throw new NotFoundException("Prospect introuvable");
    return prospect;
  }
}

function buildWhere(q: string | undefined, status: "ACTIVE" | "CONVERTED" | "ARCHIVED" | "ALL"): Prisma.ProspectWhereInput {
  return {
    ...(status === "ALL" ? {} : { status }),
    ...(q
      ? {
          OR: [
            { companyName: { contains: q, mode: "insensitive" } },
            { fiscalNumber: { contains: q, mode: "insensitive" } },
            { activitySector: { contains: q, mode: "insensitive" } },
            { contactName: { contains: q, mode: "insensitive" } },
            { contactEmail: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

/** Blank strings are stored as null; fields absent from an update are left untouched. */
function toTextFields(input: ProspectCreateInput | ProspectUpdateInput) {
  const data: Partial<Record<(typeof TEXT_FIELDS)[number], string | null>> = {};
  for (const field of TEXT_FIELDS) {
    const value = input[field];
    if (value === undefined && "version" in input) continue;
    data[field] = value?.trim() || null;
  }
  return data;
}

function escapeCsvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new BadRequestException({
    error: {
      code: "validation_error",
      message: "La requete contient des champs invalides",
      details: z.flattenError(result.error).fieldErrors,
    },
  });
}
