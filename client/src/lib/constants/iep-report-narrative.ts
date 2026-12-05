// The cards of the narrative of an IEP report, where it stands, and the words of its page.
export enum IepNarrativePart {
  STRENGTHS = "STRENGTHS",
  CHALLENGES = "CHALLENGES",
  SPECIAL_NOTE = "SPECIAL_NOTE",
  HOME_SCHOOL_POINTS = "HOME_SCHOOL_POINTS",
  NARRATIVE = "NARRATIVE",
  GOAL_NOTES = "GOAL_NOTES",
  RECOMMENDATIONS = "RECOMMENDATIONS",
}

export enum IepNarrativeStatus {
  DRAFT = "DRAFT",
  EDITOR_REVIEW = "EDITOR_REVIEW",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
}

export const IEP_NARRATIVE_STATUS_LABEL: Record<IepNarrativeStatus, string> = {
  [IepNarrativeStatus.DRAFT]: "Draft",
  [IepNarrativeStatus.EDITOR_REVIEW]: "In Review",
  [IepNarrativeStatus.REVISION_REQUESTED]: "Revision Requested",
  [IepNarrativeStatus.APPROVED]: "Approved",
};

export const IEP_NARRATIVE_PART_LABEL: Record<IepNarrativePart, string> = {
  [IepNarrativePart.STRENGTHS]: "Strengths",
  [IepNarrativePart.CHALLENGES]: "Challenges",
  [IepNarrativePart.SPECIAL_NOTE]: "Special Note",
  [IepNarrativePart.HOME_SCHOOL_POINTS]: "Home-School Points",
  [IepNarrativePart.NARRATIVE]: "Narrative",
  [IepNarrativePart.GOAL_NOTES]: "Notes per Goal",
  [IepNarrativePart.RECOMMENDATIONS]: "Recommendations",
};

// Cards written as points, one per line of the box, and cards written as notes of a goal each.
export const IEP_POINTS_PARTS: readonly IepNarrativePart[] = [IepNarrativePart.HOME_SCHOOL_POINTS, IepNarrativePart.RECOMMENDATIONS];

export enum IepNarrativeCommand {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

export enum IepNarrativeText {
  TITLE = "Narrative",
  LOADING = "Loading narrative",
  FAILED = "The narrative could not be loaded.",
  PROGRESS = "done",
  MARK_DONE = "Mark as Done",
  REOPEN = "Reopen",
  SAVE = "Save",
  SAVED = "Saved.",
  POINTS_HINT = "One point per line.",
  BLOCKED = "Every card is done, but this unit has no reviewers for this report type yet. Ask an administrator to set the phases in Report Subjects.",
  APPROVE = "Approve",
  REQUEST_REVISION = "Request Revision",
  REVISION_TITLE = "Request Revision",
  COMMENT_LABEL = "Reason",
  CONFIRM_REVISION = "Send Back",
  CLOSE = "Close",
  NEXT_TITLE = "What Happens Next",
  NEXT_CAPTION = "Steps of the narrative",
  TRAIL = "Review Trail",
  TRAIL_NONE = "Nothing has been decided yet.",
  EMPTY_CARD = "Write something before marking this card as done.",
  WRITE = "Write Narrative",
  REVIEW = "Review Narrative",
  OPEN = "Narrative",
  KIND = "Report Type",
  PERIOD = "Period",
  NO_REPORTS = "No report of this type yet. It is made once the weeks it sums up are approved.",
  WAITING_FOR = "Waiting for",
  PHASE = "Phase",
}
