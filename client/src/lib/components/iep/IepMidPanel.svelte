<script lang="ts">
  import { onMount } from "svelte";
  import { IepMidText } from "#lib/constants/copy.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { IepSemesterReportsState } from "#lib/stores/iep-semester-reports.svelte.ts";
  import { REPORT_STATUS_LABEL, reportPeriodShort } from "#lib/utils/iep-report.ts";

  // The reports of the middle of the semester of the student in a card beside the page, as the semesters are beside the IEP: the one looked at is
  // marked, and each says where its report stands.
  let { studentId, selected, onselect }: { studentId: string; selected: string | null; onselect: (id: string) => void } = $props();

  // svelte-ignore state_referenced_locally
  const reports = new IepSemesterReportsState(studentId);
  const items = $derived([...reports.items.filter((item) => item.report_type === IepReportType.MID_SEMESTER)].reverse());
  const current = $derived(selected ?? items[0]?.id ?? null);

  onMount(() => {
    void reports.load();
  });
</script>

<aside class="rail" aria-label={IepMidText.MID_SEMESTERS}>
  <h2>{IepMidText.MID_SEMESTERS}</h2>
  <ul>
    {#each items as item (item.id)}
      <li>
        <button type="button" class="mid" class:selected={item.id === current} aria-current={item.id === current ? "true" : undefined} onclick={() => onselect(item.id)}>
          <span class="name">{reportPeriodShort(item.period_start, item.period_end)}</span>
          <span class="word">{REPORT_STATUS_LABEL[item.status]}</span>
        </button>
      </li>
    {/each}
  </ul>
</aside>

<style lang="scss">
  .rail {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .mid {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 2px solid transparent;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      border-color: var(--color-border-strong);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &.selected {
      border-color: var(--color-surface-card);
      box-shadow: 0 0 0 2px var(--color-text);
    }
  }

  .name {
    font-weight: 600;
  }

  .word {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
