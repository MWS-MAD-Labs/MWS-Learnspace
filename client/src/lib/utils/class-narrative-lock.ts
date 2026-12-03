import { ReportPillar } from "#lib/constants/class-report.ts";

// What the narrative of the class writes into a report, as the server keeps it, narrative or not: every subject but a Passion activity (the mentor writes
// that one), and the parts of the homeroom teacher when the report has a subject the homeroom teacher holds.
export type NarrativeLocks = { subjects: ReadonlySet<string>; homeroom: boolean };

export const NO_LOCKS: NarrativeLocks = { subjects: new Set(), homeroom: false };

type Section = { subject: { id: string; pillar: ReportPillar | null }; homeroom_held: boolean };

export const monthlyLocks = (sections: readonly Section[]): NarrativeLocks => ({
  subjects: new Set(sections.filter((section) => section.subject.pillar !== ReportPillar.PASSION).map((section) => section.subject.id)),
  homeroom: sections.some((section) => section.homeroom_held),
});

export const periodLocks = (pillars: readonly { pillar: ReportPillar; activities: readonly { subject: { id: string } }[] }[]): NarrativeLocks => ({
  subjects: new Set(pillars.filter((group) => group.pillar !== ReportPillar.PASSION).flatMap((group) => group.activities.map((activity) => activity.subject.id))),
  homeroom: false,
});
