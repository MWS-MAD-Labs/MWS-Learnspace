// What the narrative of the class writes into a report. Pillar is presentation metadata only.
export type NarrativeLocks = { subjects: ReadonlySet<string> };

export const NO_LOCKS: NarrativeLocks = { subjects: new Set() };

type Section = { subject: { id: string } };

export const monthlyLocks = (sections: readonly Section[]): NarrativeLocks => ({
  subjects: new Set(sections.map((section) => section.subject.id)),
});

export const periodLocks = (pillars: readonly { activities: readonly { subject: { id: string } }[] }[]): NarrativeLocks => ({
  subjects: new Set(pillars.flatMap((group) => group.activities.map((activity) => activity.subject.id))),
});
