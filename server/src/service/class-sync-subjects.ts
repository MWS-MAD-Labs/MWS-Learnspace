import type { Prisma, ReportPillar } from "../generated/prisma/client";
import { AcademicSyncValidationError } from "./central-sync-fetch";
import { subjectIdentity, subjectKey, type ClassCatalog, type IncomingAssignment, type IncomingSubject } from "./class-sync-catalog";
import { mergeSubjectsInTx } from "./subject-merge-service";

type Db = Pick<Prisma.TransactionClient, "subject" | "subjectAlias">;
type Tx = Prisma.TransactionClient;

export type MatchedSubject = { id: string; name: string; name_key: string; central_id: string | null; pillar: ReportPillar | null; homeroom_held: boolean; is_religion_subject: boolean; religion_coverage_mode: "ALL" | "SELECTED"; religion_codes: string[] };

// Each subject Central sends, with the row it lands on, or null when it is new.
export type SubjectMatches = Map<string, MatchedSubject | null>;

// A subject with an id is matched by that id, also as an alias of a subject it was merged into; one without by what it is called.
// A subject with an id that is new to Learnspace takes the one of the same name that no id was known for, so it is not made twice.
export async function matchSubjects(db: Db, subjects: Map<string, IncomingSubject>): Promise<SubjectMatches> {
  const incoming = [...subjects.values()];
  const centralIds = incoming.flatMap((item) => (item.centralId ? [item.centralId] : []));
  const nameKeys = incoming.map((item) => subjectKey(item.name));
  const select = { id: true, name: true, name_key: true, central_id: true, pillar: true, homeroom_held: true, is_religion_subject: true, religion_coverage_mode: true, religion_codes: true } as const;
  const rows = await db.subject.findMany({ where: { OR: [{ central_id: { in: centralIds } }, { name_key: { in: nameKeys } }] }, select });
  const aliases = await db.subjectAlias.findMany({ where: { OR: [{ central_id: { in: centralIds } }, { name_key: { in: nameKeys } }] }, select: { name_key: true, central_id: true, subject: { select } } });

  const byCentral = new Map(rows.flatMap((row) => (row.central_id ? [[row.central_id, row] as const] : [])));
  const byKey = new Map(rows.map((row) => [row.name_key, row]));
  const aliasByCentral = new Map(aliases.flatMap((alias) => (alias.central_id ? [[alias.central_id, alias.subject] as const] : [])));
  const aliasByKey = new Map(aliases.flatMap((alias) => (alias.name_key ? [[alias.name_key, alias.subject] as const] : [])));

  const matches: SubjectMatches = new Map();
  for (const [token, item] of subjects) {
    const key = subjectKey(item.name);
    if (item.centralId) {
      const sameName = byKey.get(key);
      matches.set(token, byCentral.get(item.centralId) ?? aliasByCentral.get(item.centralId) ?? (sameName && sameName.central_id === null ? sameName : null));
    } else {
      matches.set(token, byKey.get(key) ?? aliasByKey.get(key) ?? null);
    }
  }
  return matches;
}

// The assignments keyed by the row of their subject.
export function rekeyAssignments(catalog: ClassCatalog, matches: SubjectMatches, keyOf: (assignment: IncomingAssignment, identity: string | null) => string): Map<string, IncomingAssignment> {
  const rekeyed = new Map<string, IncomingAssignment>();
  for (const assignment of catalog.assignments.values()) {
    const match = assignment.subjectToken === null ? null : (matches.get(assignment.subjectToken) ?? null);
    const identity = assignment.subjectToken === null ? null : match ? subjectIdentity(match.id) : `new:${assignment.subjectToken}`;
    rekeyed.set(keyOf(assignment, identity), assignment);
  }
  return rekeyed;
}

// A subject sent with no id only finds its row; it never renames it, as it may be an old name of a subject that was merged.
export const subjectChanged = (match: MatchedSubject, item: IncomingSubject) => item.centralId !== null && (
  match.name !== item.name ||
  match.name_key !== subjectKey(item.name) ||
  match.central_id !== item.centralId ||
  (item.pillar !== undefined && match.pillar !== item.pillar) ||
  (item.homeroomHeld !== undefined && match.homeroom_held !== item.homeroomHeld) ||
  (item.isReligionSubject !== undefined && match.is_religion_subject !== item.isReligionSubject) ||
  (item.religionCoverageMode !== undefined && match.religion_coverage_mode !== item.religionCoverageMode) ||
  (item.religionCodes !== undefined && JSON.stringify(match.religion_codes) !== JSON.stringify(item.religionCodes))
);

// Writes the subjects Central sends: the ones there are follow Central (a rename too), the new ones are made. Gives the id of each.
export async function writeSubjectRows(tx: Tx, subjects: Map<string, IncomingSubject>, matches: SubjectMatches, syncedAt: Date): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const [token, item] of subjects) {
    const nameKey = subjectKey(item.name);
    const match = matches.get(token) ?? null;
    // Matches were read before the transaction; an earlier subject of this one may have merged it away.
    const current = match ? await tx.subject.findUnique({ where: { id: match.id } }) : null;
    const other = current && item.centralId === null ? null : await tx.subject.findUnique({ where: { name_key: nameKey } });
    if (other && other.id !== current?.id) {
      // The name is another subject's. One no id is known for is the same subject written twice; one Central knows by another id is a real clash.
      if (other.central_id !== null && other.central_id !== item.centralId) throw new AcademicSyncValidationError(`Subjects ${other.central_id} and ${item.centralId ?? token} have the same name`);
      if (current) await mergeSubjectsInTx(tx, other.id, current.id);
      else if (item.centralId === null || other.central_id === item.centralId) {
        ids.set(token, other.id);
        continue;
      } else {
        // A subject with an id that has the name of one without: it takes that subject over.
        await tx.subject.update({ where: { id: other.id }, data: { central_id: item.centralId, synced_at: syncedAt, ...(item.pillar !== undefined ? { pillar: item.pillar } : {}), ...(item.homeroomHeld !== undefined ? { homeroom_held: item.homeroomHeld } : {}), ...(item.isReligionSubject !== undefined ? { is_religion_subject: item.isReligionSubject, religion_coverage_mode: item.religionCoverageMode ?? "ALL", religion_codes: item.religionCodes ?? [] } : {}) } });
        ids.set(token, other.id);
        continue;
      }
    }
    if (current) {
      await tx.subject.update({ where: { id: current.id }, data: item.centralId ? { name: item.name, name_key: nameKey, central_id: item.centralId, synced_at: syncedAt, ...(item.pillar !== undefined ? { pillar: item.pillar } : {}), ...(item.homeroomHeld !== undefined ? { homeroom_held: item.homeroomHeld } : {}), ...(item.isReligionSubject !== undefined ? { is_religion_subject: item.isReligionSubject, religion_coverage_mode: item.religionCoverageMode ?? "ALL", religion_codes: item.religionCodes ?? [] } : {}) } : { synced_at: syncedAt } });
      ids.set(token, current.id);
    } else {
      const created = await tx.subject.create({ data: { central_id: item.centralId, name_key: nameKey, name: item.name, pillar: item.pillar ?? null, homeroom_held: item.homeroomHeld ?? false, is_religion_subject: item.isReligionSubject ?? false, religion_coverage_mode: item.religionCoverageMode ?? "ALL", religion_codes: item.religionCodes ?? [], synced_at: syncedAt }, select: { id: true } });
      ids.set(token, created.id);
    }
  }
  return ids;
}
