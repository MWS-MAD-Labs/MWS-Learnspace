<script lang="ts">
  import { Button } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { IepPublishText } from "#lib/constants/copy.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";

  let { state }: { state: IepReportState } = $props();

  const report = $derived(state.report);
  const publication = $derived(report?.publication ?? null);
  const guardians = $derived(state.publications[0]?.guardians ?? []);
  const newerWaiting = $derived(!!report && !!publication && publication.report_version < report.current.version_number);
</script>

{#if report && (publication || report.can_publish)}
  <section class="shared" aria-labelledby="report-shared">
    <header class="head">
      <h2 id="report-shared">{IepPublishText.TITLE}</h2>
      {#if report.can_publish}
        <Button label={publication ? IepPublishText.PUBLISH_AGAIN : IepPublishText.PUBLISH} loading={state.saving} onclick={() => state.publish()} />
      {/if}
    </header>
    {#if publication}
      <p class="line">
        {IepPublishText.SHARED}
        {formatSchoolDateTime(publication.published_at, SCHOOL_TIME_ZONE)}
        {IepPublishText.BY}
        {publication.published_by}
        <span class="muted">({IepPublishText.VERSION} {publication.report_version})</span>
      </p>
      <p class="line">{publication.acknowledged_count} / {publication.guardian_count} {IepPublishText.READ_COUNT}</p>
      {#if newerWaiting}
        <p class="warning" role="status">{IepPublishText.NEWER_NOT_SHARED}</p>
      {/if}
      {#if guardians.length > 0}
        <ul class="guardians">
          {#each guardians as guardian (guardian.id)}
            <li>
              <span>{guardian.full_name}</span>
              <span class="muted">{guardian.acknowledged_at ? `${IepPublishText.READ} ${formatSchoolDateTime(guardian.acknowledged_at, SCHOOL_TIME_ZONE)}` : IepPublishText.NOT_READ}</span>
            </li>
          {/each}
        </ul>
      {/if}
    {:else}
      <p class="muted">{IepPublishText.NOT_SHARED}</p>
    {/if}
  </section>
{/if}

<style lang="scss">
  .shared {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: var(--text-md);
  }

  .line {
    color: var(--color-primary);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .warning {
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
  }

  .guardians {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .guardians li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-2);
    color: var(--color-primary);
  }
</style>
