// Things that can need a person's attention, each shown as a red dot on the menu item that leads to it. Add a key when a feature
// has something to wait for, then its source in lib/utils/attention-sources.ts.
export enum AttentionKey {
  // The documents of the IEP that wait for the person: to review, to sign off, or sent back to them.
  IEP_REPORTS = "iep-reports",
  // What an SE teacher still owes for this week.
  IEP_WORK = "iep-work",
  CLASS_REPORTS = "class-reports",
}
