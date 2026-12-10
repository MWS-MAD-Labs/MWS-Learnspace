<script lang="ts">
  import StatRow from "#lib/components/ui/StatRow.svelte";
  import { SchoolSummaryText } from "#lib/constants/copy.ts";
  import type { SummaryKpis } from "#lib/utils/dashboard-summary.ts";

  let { kpis }: { kpis: SummaryKpis } = $props();

  const percent = (value: number | null) => (value === null ? "-" : `${value}%`);
  const tiles = $derived([
    { label: SchoolSummaryText.ATTENDANCE_RATE, value: percent(kpis.rate) },
    { label: SchoolSummaryText.RECORDING_COVERAGE, value: percent(kpis.coverage) },
    { label: SchoolSummaryText.STUDENTS, value: String(kpis.students) },
    { label: SchoolSummaryText.NOT_RECORDED, value: String(kpis.notRecorded) },
    { label: SchoolSummaryText.CLASSES, value: String(kpis.classes) },
    { label: SchoolSummaryText.HOMEROOM_TEACHERS, value: kpis.homeroomTeachers === null ? "-" : String(kpis.homeroomTeachers) },
    { label: SchoolSummaryText.SE_TEACHERS, value: kpis.seTeachers === null ? "-" : String(kpis.seTeachers) },
  ]);
</script>

<StatRow stats={tiles} />
