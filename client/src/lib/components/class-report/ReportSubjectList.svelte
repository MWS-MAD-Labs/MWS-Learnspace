<script lang="ts">
  import SubjectGroups from "#lib/components/class-report/SubjectGroups.svelte";
  import { ClassReportText } from "#lib/constants/class-report.ts";
  import { monthlyCards } from "#lib/utils/subject-cards.ts";
  import type { ReportOverview, ReportSection } from "#lib/validation/class-report.ts";

  // The subjects of the month as cards by group; see SubjectGroups.
  let { classId, sections, overview }: { classId: string; sections: readonly ReportSection[]; overview: ReportOverview } = $props();
</script>

<SubjectGroups cards={monthlyCards(sections, overview, classId)} hint={ClassReportText.SUBJECTS_HINT} writtenBy={ClassReportText.WRITTEN_BY} idPrefix="subjects" />
