import { z } from "zod";

const optionalText = z.string().trim().max(500).optional().or(z.literal(""));
// "" is kept (not turned into undefined) so clearing the field on edit stores null.
const optionalEmail = z.string().trim().email().optional().or(z.literal(""));

// Every prospect field is optional: a prospect is often only a name or a phone number.
export const prospectCreateSchema = z.object({
  companyName: optionalText,
  fiscalNumber: optionalText,
  address: optionalText,
  zone: optionalText,
  activitySector: optionalText,
  applicationDomain: optionalText,
  contactName: optionalText,
  contactPosition: optionalText,
  contactPhone: optionalText,
  contactEmail: optionalEmail,
  notes: z.string().trim().max(5000).optional().or(z.literal("")),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#125885"),
});

export const prospectUpdateSchema = prospectCreateSchema.partial().extend({
  version: z.coerce.number().int().positive(),
});

export const prospectListQuerySchema = z.object({
  q: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  perPage: z.coerce.number().int().positive().max(100).default(20),
  sortBy: z.enum(["companyName", "activitySector", "status", "createdAt"]).default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  status: z.enum(["ACTIVE", "CONVERTED", "ARCHIVED", "ALL"]).default("ACTIVE"),
});

// Conversion only needs the optimistic-lock version; client fields come from the prospect.
export const prospectConvertSchema = z.object({
  version: z.coerce.number().int().positive(),
});

export type ProspectCreateInput = z.infer<typeof prospectCreateSchema>;
export type ProspectUpdateInput = z.infer<typeof prospectUpdateSchema>;
export type ProspectListQuery = z.infer<typeof prospectListQuerySchema>;
export type ProspectConvertInput = z.infer<typeof prospectConvertSchema>;
