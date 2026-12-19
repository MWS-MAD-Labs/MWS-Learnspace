# Project Notes

Use this file for project-specific notes and handoffs.

Completed notes must be marked with `[x]` and include the completion date.

- [x] 2026-12-19 Narrative level labels now use configured scale names, Monthly photos are labeled Highlight Of The Month, and Mid Semester or Semester narrative photos are split into Formal Photo and Signature Photo tabs.
- [x] 2026-12-20 Required photo readiness now gates narrative submission, while Final Check is removed from the visible workflow trail and Editor Review remains the next stage after Send.
- [x] 2026-12-20 A narrative section can be marked Done while required photos are still missing; the narrative remains Draft until the teacher explicitly marks Photos as Done.
- [x] 2026-12-20 Photos are locked during Editor Review and after approval; in Draft or Revision Requested, the teacher must explicitly Reopen Photos before changing a completed photo section.
- [x] 2026-12-20 Monthly Sections is disabled from the active Report Setup UI because it is not used in the current Monthly flow; legacy backend data is preserved.
- [x] 2026-12-20 Review Phases support class-level overrides with unit inheritance, class-specific reviewer candidates, and cross-unit reviewers with the required report permissions.
- [x] 2026-12-20 Staff Monthly Guardian View projects the latest in-review narrative for editor preview; Guardian Portal publications remain snapshot-based and only show sent reports.
- [x] 2026-12-20 Staff preview and PDF use narrative objectives as the source of truth and append custom Learning Objective subjects missing from an older report sheet.
- [x] 2026-12-20 Staff preview also reads the persisted narrative subject rows directly, so objectives remain visible when the report sheet has stale or empty objective JSON during review.
- [x] 2026-12-20 Staff Monthly preview filters out report subjects removed from the current narrative, preventing deleted Learning Objectives from reappearing.
- [x] 2026-12-20 Staff preview uses the current subject name instead of a stale report snapshot name, fixing renamed Learning Objectives such as `asd`.
- [x] 2026-12-20 Report reviewers assigned through unit or class review phases remain gated by their unit scope; review-phase candidates are limited to the configured unit and required phase permission.
- [x] 2026-12-20 Subject Teacher and Mentor PC must explicitly complete Learning Objectives or mark them Not Applicable through a confirmation toggle; Homeroom and Supporting Homeroom remain required.
