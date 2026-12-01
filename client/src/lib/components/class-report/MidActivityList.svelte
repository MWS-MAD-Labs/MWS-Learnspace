<script lang="ts">
  import SubjectGroups from "#lib/components/class-report/SubjectGroups.svelte";
  import { MidReportText } from "#lib/constants/class-report.ts";
  import { midCards } from "#lib/utils/subject-cards.ts";
  import type { MidOverview, MidReport } from "#lib/validation/mid-report.ts";

  // The activities of the semester as cards by group; see SubjectGroups.
  let { classId, semesterId, pillars, overview }: { classId: string; semesterId: string; pillars: MidReport["pillars"]; overview: MidOverview } = $props();
</script>

<SubjectGroups cards={midCards(pillars, overview, classId, semesterId)} hint={MidReportText.ACTIVITIES_HINT} writtenBy={MidReportText.WRITTEN_BY} idPrefix="activities" />
