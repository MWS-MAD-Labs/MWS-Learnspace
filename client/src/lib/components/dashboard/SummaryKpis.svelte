<script lang="ts">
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

<dl class="kpis">
  {#each tiles as tile (tile.label)}
    <div class="tile">
      <dt>{tile.label}</dt>
      <dd>{tile.value}</dd>
    </div>
  {/each}
</dl>

<style lang="scss">
  .kpis {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    @include mobile {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .tile {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-weight: 600;
  }
</style>
