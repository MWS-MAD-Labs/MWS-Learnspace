import { createHash } from "node:crypto";
import type { IepCoverageStatus } from "../constants/iep";
import { IepPublicationStatus, type IepDeliveryState, type IepNarrativeStatus, type IepReportStatus, type IepReportType, type GuardianRelationship, type IepReviewDecision, type Prisma } from "../generated/prisma/client";
import { formatIsoDate } from "../utils/date";
import type { ShortGoalLink } from "../service/iep-short-goal";

// What a report holds once built. It is stored as it was, so a later change to the evidence never rewrites it.
export type IepReportSnapshotGoal = {
  goal_id: string;
  // The first goal of the chain this goal carries on, so a summary follows one goal through the weeks. Older snapshots do not have it.
  chain_id?: string;
  // Goal 1, Goal 2. Older snapshots do not have it.
  goal_number?: number;
  goal_version_id: string;
  goal_text: string;
  strategy_support: string;
  // The short term goal this goal follows and the long term goal it is under, as they were when the report was built. A snapshot made
  // before the goals followed the IEP of the semester, or of a goal that follows none, does not have them.
  short_goal?: { id: string; number: string };
  // Only a snapshot made while a long term goal still had an area holds one.
  long_goal?: { id: string; number: string; area?: string; statement: string };
  // Only a snapshot made before the criteria were written into the goal has them.
  success_criteria?: string;
  status: "ACTIVE" | "ACHIEVED";
  latest_score: number;
  evidence_count: number;
};

export type IepReportSnapshotEntry = {
  entry_id: string;
  week_starting: string;
  goal_id: string;
  score: number;
  achievement_confirmed: boolean;
  strategy_support: string;
  response_outcome: string;
  // A snapshot made before the notes were written once for the week has these for each goal, and no week notes.
  strengths?: string;
  support_needs?: string;
  home_school_connection?: string;
  activity?: string | null;
  setting?: string | null;
  frequency?: string | null;
};

// What was seen of one whole week: the same for every goal of it.
export type IepReportWeekNotes = {
  week_starting: string;
  strengths: string;
  challenges: string;
  special_note: string | null;
  home_school_points: string[];
  // The photos of the week (documentation), in the order they were added. Staff only: the copy for the family has none.
  photos?: { attachment_id: string; name: string }[];
};

export type IepReportSnapshot = {
  student: { id: string; full_name: string };
  report_type: IepReportType;
  period_start: string;
  period_end: string;
  generated_at: string;
  // How many weeks the period asks for and how many were written. Older snapshots do not have them.
  weeks_expected?: number;
  weeks_written?: number;
  // A semester summary: the plans it sums up, and how many plans ended in its days, reported or not.
  plans?: { period_start: string; period_end: string; weeks: number }[];
  plans_total?: number;
  // The weeks a summary sums up: the weekly report and the version each came from.
  sources?: { report_id: string; report_version: number; period_start: string }[];
  // The weeks of its days that had a plan and no approved report, never made up.
  weeks_missing?: string[];
  goals: IepReportSnapshotGoal[];
  entries: IepReportSnapshotEntry[];
  week_notes?: IepReportWeekNotes[];
  // A summary only: what the SE teacher wrote about the period, and what the parents are asked to do, kept when the summary is built again.
  narrative?: string;
  recommendations?: string[];
  // A mid semester report: what the teacher says of each goal, by the goal of the report.
  goal_notes?: { goal_id: string; text: string }[];
};

// What a guardian gets of a report: the report as the school keeps it on paper, the same as the sheet that is printed for the staff. It
// holds the scores, the strategy and support, the notes of each week with the special note, and the photos of the weeks. The review comments
// and who wrote what are not in it.
export type GuardianCopy = {
  student: { id: string; full_name: string };
  report_type: IepReportType;
  period_start: string;
  period_end: string;
  published_at: string;
  class_label: string | null;
  se_teachers: string[];
  snapshot: IepReportSnapshot;
};

export type GuardianCopyMeta = { class_label: string | null; se_teachers: string[] };

export function toGuardianCopy(snapshot: IepReportSnapshot, meta: GuardianCopyMeta, publishedAt: Date): GuardianCopy {
  return {
    student: snapshot.student,
    report_type: snapshot.report_type,
    period_start: snapshot.period_start,
    period_end: snapshot.period_end,
    published_at: publishedAt.toISOString(),
    ...meta,
    snapshot,
  };
}

// The copy kept with a publication. One kept before the copy held the whole report is made again from the version it was made from.
export function readGuardianCopy(stored: unknown, version: IepReportSnapshot, publishedAt: Date): GuardianCopy {
  const copy = stored as Partial<GuardianCopy> | null;
  return copy && typeof copy === "object" && "snapshot" in copy ? (copy as GuardianCopy) : toGuardianCopy(version, { class_label: null, se_teachers: [] }, publishedAt);
}

export type IepDeliveryResponse = {
  state: IepDeliveryState | null;
  send_on: string | null;
  sent_at: string | null;
  guardian_count: number;
  acknowledged_count: number;
  note: string | null;
  // The SE teacher of the student can send it now: it is approved and not sent yet.
  can_send: boolean;
};

// A person who acted on a report, with the role they have, so a reader can tell the teacher from the coordinator from anyone else.
export type IepPerson = { name: string; email: string; role: string; permissions: string[] };
export const personSelect = { email: true, full_name: true, role: true, permissions: true } as const;
export const toPerson = (user: { email: string; full_name: string | null; role: string; permissions: string[] }): IepPerson => ({
  name: user.full_name ?? user.email.split("@")[0]!,
  email: user.email,
  role: user.role,
  permissions: user.permissions,
});

export type IepPublicationSummary = {
  id: string;
  number: number;
  report_version: number;
  published_at: string;
  published_by: IepPerson;
  guardian_count: number;
  acknowledged_count: number;
};

export type IepReportReviewResponse = {
  id: string;
  report_version: number;
  decision: IepReviewDecision;
  comment: string | null;
  actor: IepPerson;
  created_at: string;
  // The fields a revision of a weekly report asked to be put right, and whether the teacher marked each one fixed.
  items: { id: string; target: string; ref: string | null; comment: string; resolved: boolean }[];
};

// The people and words around a student that a text of the teacher may name; read on the page of the report, never kept in the snapshot.
export type IepStudentWords = {
  nick_name: string;
  homeroom_teachers: string[];
  supporting_homeroom_teachers: string[];
  subject_teachers: { subject: string; name: string }[];
  principal: string | null;
  se_head: string | null;
  guardians: { name: string; relationship: GuardianRelationship }[];
};

// `can_resend`: the coordinator can mail again the guardians who did not get the email of the report that is out.
export type IepReportResponse = {
  id: string;
  student: { id: string; nis: string | null; full_name: string };
  // "9 Monte Rosa": the grade and the class of the student, and the SE teachers of the student, as the paper names them.
  class_label: string | null;
  se_teachers: string[];
  student_words: IepStudentWords;
  // The plan the report closes; null for a semester summary.
  plan_id: string | null;
  report_type: IepReportType;
  period_start: string;
  period_end: string;
  status: IepReportStatus;
  // Rises with every change, to refuse a stale action.
  version: number;
  // The evidence of the period changed after the report was built.
  is_stale: boolean;
  current: { id: string; version_number: number; generated_at: string; generated_by: IepPerson; snapshot: IepReportSnapshot };
  reviews: IepReportReviewResponse[];
  // The days of the report are over.
  period_ended: boolean;
  // The publication guardians see now, if any.
  publication: IepPublicationSummary | null;
  can_publish: boolean;
  can_resend: boolean;
  // How the approved weekly report goes to the guardians; null for any other report.
  delivery: IepDeliveryResponse | null;
};

export type IepReportItem = {
  id: string;
  student: { id: string; full_name: string };
  plan_id: string | null;
  report_type: IepReportType;
  period_start: string;
  period_end: string;
  status: IepReportStatus;
  version: number;
  is_stale: boolean;
  // The days of the report are over; while they are not, the report keeps growing with the weeks.
  period_ended: boolean;
  in_progress: boolean;
  version_number: number;
  generated_at: string;
  updated_at: string;
  // When it was last published to guardians, if it was.
  published_at: string | null;
};

// A report of the queue says how far its narrative has come: its status (none until the first card is written) and the cards done of those it holds.
export type IepReportQueueItem = IepReportItem & { narrative: { status: IepNarrativeStatus | null; done: number; total: number } };

export type IepReportQueueResponse = {
  items: IepReportQueueItem[];
  paging: { page: number; size: number; total: number; total_pages: number };
};

export type IepReportPeriodsResponse = { items: { period_start: string; period_end: string }[] };

export type IepReportListResponse = {
  items: IepReportItem[];
  paging: { page: number; size: number; total: number; total_pages: number };
};

export const reportInclude = {
  student: { select: { id: true, nis: true, full_name: true } },
  versions: { orderBy: { version_number: "desc" }, take: 1, include: { generated_by: { select: personSelect } } },
  reviews: { orderBy: { created_at: "asc" }, include: { report_version: { select: { version_number: true } }, actor: { select: personSelect }, items: { orderBy: { created_at: "asc" } } } },
  publications: { where: { status: IepPublicationStatus.PUBLISHED }, orderBy: { number: "desc" }, take: 1, include: { published_by: { select: personSelect }, report_version: { select: { version_number: true } }, _count: { select: { acknowledgments: true } } } },
} as const satisfies Prisma.IepReportInclude;

export type ReportRow = Prisma.IepReportGetPayload<{ include: typeof reportInclude }>;

// The submitted evidence a period is built from, and the hash that tells whether it is still the same.
// The entries come with their week only; the words of the goal and its status are read next, one query each, because a
// transaction has one connection and relations read side by side would run on it at the same time.
export const coverageEntryInclude = {
  evidence: { select: { id: true, week_starting: true, strengths: true, challenges: true, special_note: true, home_school_points: true } },
} as const satisfies Prisma.IepEvidenceEntryInclude;

export type CoverageEntry = Prisma.IepEvidenceEntryGetPayload<{ include: typeof coverageEntryInclude }> & {
  goal_version: { goal_text: string; strategy_support: string; short_goal_id: string | null };
  goal: { status: "ACTIVE" | "ACHIEVED"; origin_goal_id: string | null };
  // The photos of the evidence of its week.
  photos: { id: string; name: string }[];
};

export const coverageHash = (entries: readonly { id: string; updated_at: Date }[]) =>
  createHash("sha256")
    .update(
      entries
        .map((entry) => `${entry.id}:${entry.updated_at.toISOString()}`)
        .sort()
        .join("\n"),
    )
    .digest("hex");

// The hash of what a semester summary was made from: the latest version of each approved plan report in its days.
export const summaryHash = (versionIds: readonly string[]) => createHash("sha256").update([...versionIds].sort().join("\n")).digest("hex");

type SummarySource = { snapshot: IepReportSnapshot; plan: { period_start: string; period_end: string; weeks: number }; report: { id: string; version: number } };

// A month or a semester is the weekly reports summed up: a goal that carries on in later plans (the same words) is one goal with every week.
export function buildSummarySnapshot(
  student: { id: string; full_name: string },
  type: IepReportType,
  period: { start: string; end: string },
  sources: readonly SummarySource[],
  plansTotal: number,
  now: Date,
  weeksMissing: string[] = [],
): IepReportSnapshot {
  const ordered = [...sources].sort((a, b) => a.plan.period_start.localeCompare(b.plan.period_start));
  // A goal is followed by its chain, so a goal whose words changed on the way stays one; a snapshot made before chains has the words.
  const merged = new Map<string, IepReportSnapshotGoal>();
  const idOf = new Map<string, string>();
  for (const source of ordered) {
    for (const goal of source.snapshot.goals) {
      const key = goal.chain_id ?? `words:${goal.goal_text}`;
      const before = merged.get(key);
      idOf.set(goal.goal_id, before?.goal_id ?? goal.goal_id);
      merged.set(key, before ? { ...goal, goal_id: before.goal_id, chain_id: before.chain_id, evidence_count: before.evidence_count + goal.evidence_count } : goal);
    }
  }
  const entries = ordered.flatMap((source) => source.snapshot.entries.map((entry) => ({ ...entry, goal_id: idOf.get(entry.goal_id) ?? entry.goal_id }))).sort((a, b) => a.week_starting.localeCompare(b.week_starting));
  return {
    student,
    report_type: type,
    period_start: period.start,
    period_end: period.end,
    generated_at: now.toISOString(),
    weeks_expected: ordered.reduce((sum, source) => sum + (source.snapshot.weeks_expected ?? source.plan.weeks), 0),
    weeks_written: ordered.reduce((sum, source) => sum + (source.snapshot.weeks_written ?? source.plan.weeks), 0),
    plans: ordered.map((source) => source.plan),
    plans_total: plansTotal,
    sources: ordered.map((source) => ({ report_id: source.report.id, report_version: source.report.version, period_start: source.plan.period_start })),
    weeks_missing: weeksMissing,
    goals: [...merged.values()].map((goal) => {
      const own = entries.filter((entry) => entry.goal_id === goal.goal_id);
      return { ...goal, latest_score: own.at(-1)?.score ?? goal.latest_score };
    }),
    entries,
    // Only the weeks of the days the summary sums up: a week of another month is not in it.
    week_notes: ordered.flatMap((source) => source.snapshot.week_notes ?? []).filter((note) => note.week_starting >= period.start && note.week_starting <= period.end).sort((a, b) => a.week_starting.localeCompare(b.week_starting)),
  };
}

// The notes of each week of the entries, once for the week.
function weekNotesOf(entries: readonly CoverageEntry[], period: { start: string; end: string }): IepReportWeekNotes[] {
  const byWeek = new Map<string, IepReportWeekNotes>();
  for (const entry of entries) {
    const week = formatIsoDate(entry.evidence.week_starting);
    // A week that starts outside the days of the report belongs to another report.
    if (week < period.start || week > period.end || byWeek.has(week)) continue;
    const { strengths, challenges, special_note, home_school_points } = entry.evidence;
    byWeek.set(week, { week_starting: week, strengths, challenges, special_note, home_school_points, photos: entry.photos.map((photo) => ({ attachment_id: photo.id, name: photo.name })) });
  }
  return [...byWeek.values()];
}

export function buildSnapshot(
  student: { id: string; full_name: string },
  type: IepReportType,
  period: { start: string; end: string },
  entries: readonly CoverageEntry[],
  now: Date,
  weeks: { expected: number; written: number } | null = null,
  numbers: ReadonlyMap<string, number> = new Map(),
  links: ReadonlyMap<string, ShortGoalLink> = new Map(),
): IepReportSnapshot {
  const ordered = [...entries].sort((a, b) => a.evidence.week_starting.getTime() - b.evidence.week_starting.getTime());
  const byGoal = new Map<string, CoverageEntry[]>();
  for (const entry of ordered) byGoal.set(entry.goal_id, [...(byGoal.get(entry.goal_id) ?? []), entry]);
  return {
    student,
    report_type: type,
    period_start: period.start,
    period_end: period.end,
    generated_at: now.toISOString(),
    ...(weeks ? { weeks_expected: weeks.expected, weeks_written: weeks.written } : {}),
    goals: [...byGoal.values()].map((goalEntries) => {
      const latest = goalEntries[goalEntries.length - 1]!;
      const link = latest.goal_version.short_goal_id ? links.get(latest.goal_version.short_goal_id) : undefined;
      return {
        goal_id: latest.goal_id,
        chain_id: latest.goal.origin_goal_id ?? latest.goal_id,
        ...(numbers.has(latest.goal.origin_goal_id ?? latest.goal_id) ? { goal_number: numbers.get(latest.goal.origin_goal_id ?? latest.goal_id)! } : {}),
        goal_version_id: latest.goal_version_id,
        goal_text: latest.goal_version.goal_text,
        strategy_support: latest.goal_version.strategy_support,
        ...(link ? { short_goal: link.short_goal, long_goal: link.long_goal } : {}),
        status: latest.goal.status,
        latest_score: latest.score,
        evidence_count: goalEntries.length,
      };
    }),
    entries: ordered.map((entry) => ({
      entry_id: entry.id,
      week_starting: formatIsoDate(entry.evidence.week_starting),
      goal_id: entry.goal_id,
      score: entry.score,
      achievement_confirmed: entry.achievement_confirmed,
      strategy_support: entry.strategy_support,
      response_outcome: entry.response_outcome,
    })),
    week_notes: weekNotesOf(ordered, period),
  };
}

export type IepCoverageWeek = { week_starting: string; status: IepCoverageStatus; note: string | null };

// The weeks a period asks for. Complete once the period ended, none is draft or missing, and at least one was submitted.
export type IepCoverageResponse = {
  plan_id: string;
  period_start: string;
  period_end: string;
  period_ended: boolean;
  complete: boolean;
  weeks: IepCoverageWeek[];
};
