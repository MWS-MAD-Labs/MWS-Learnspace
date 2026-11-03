<script lang="ts">
  import { ClassAnalyticsText, DashboardText } from "#lib/constants/copy.ts";
  import { classAttendanceRoute, Route } from "#lib/constants/routes.ts";
  import { percentText, type SchoolSummary } from "#lib/utils/dashboard.ts";

  let { school, failed, date }: { school: SchoolSummary | null; failed: boolean; date: string } = $props();
</script>

<section class="block" aria-labelledby="school-today-title">
  <h2 id="school-today-title">{DashboardText.SCHOOL}</h2>
  {#if failed}
    <p class="note">{DashboardText.FAILED}</p>
  {:else if school}
    <dl class="metrics">
      <div><dt>{DashboardText.CLASSES_COMPLETE}</dt><dd>{school.classesComplete} {DashboardText.OF} {school.classesTotal}</dd></div>
      <div><dt>{ClassAnalyticsText.ATTENDANCE_RATE}</dt><dd>{percentText(school.rate)}</dd></div>
      <div><dt>{ClassAnalyticsText.RECORDING_COVERAGE}</dt><dd>{percentText(school.coverage)}</dd></div>
      <div><dt>{ClassAnalyticsText.NOT_RECORDED}</dt><dd>{school.notRecorded}</dd></div>
    </dl>
    {#if school.incomplete.length === 0}
      <p class="note">{DashboardText.EVERY_CLASS_DONE}</p>
    {:else}
      <h3>{DashboardText.STILL_TO_SUBMIT}</h3>
      <ul class="incomplete">
        {#each school.incomplete as klass (klass.id)}
          <li>
            <a class="link" href={classAttendanceRoute(klass.id, date)}>{klass.name}</a>
            <span class="note">{klass.notRecorded} {ClassAnalyticsText.NOT_RECORDED.toLocaleLowerCase()}</span>
          </li>
        {/each}
      </ul>
      {#if school.hidden > 0}
        <p class="note">{school.hidden} {DashboardText.MORE}</p>
      {/if}
    {/if}
    <a class="link" href={Route.CLASSES_ANALYTICS}>{DashboardText.VIEW_ALL}</a>
  {/if}
</section>

<style lang="scss">
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    h2 {
      margin: 0;
      font-size: var(--text-md);
    }

    h3 {
      margin: 0;
      font-size: var(--text-sm);
    }
  }

  .metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;

    div {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    dt {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }

    dd {
      margin: 0;
      font-family: var(--font-heading);
      font-size: var(--text-xl);
      font-weight: 600;
    }
  }

  .incomplete {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: baseline;
      gap: var(--space-3);
      padding-left: var(--space-3);
      box-shadow: inset 3px 0 0 var(--color-warning);
    }
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .link {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  @include mobile {
    .metrics {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
