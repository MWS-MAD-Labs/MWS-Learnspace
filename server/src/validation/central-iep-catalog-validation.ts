import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { IepCatalogKind } from "../generated/prisma/client";

// The kinds Central keeps: the subjects of an IEP are the subjects of Central, not an item of this list.
const CENTRAL_KINDS = Object.values(IepCatalogKind).filter((kind) => kind !== IepCatalogKind.SUBJECT) as [IepCatalogKind, ...IepCatalogKind[]];

export const centralIepCatalogItemSchema = z.object({
  id: z.string().trim().min(1).max(LIMITS.CENTRAL_ID_MAX),
  kind: z.enum(CENTRAL_KINDS),
  label: z.string().trim().min(1).max(LIMITS.IEP_CATALOG_LABEL_MAX),
  position: z.number().int().min(0).max(LIMITS.IEP_CATALOG_ITEMS_MAX * 10),
  is_active: z.boolean(),
});
