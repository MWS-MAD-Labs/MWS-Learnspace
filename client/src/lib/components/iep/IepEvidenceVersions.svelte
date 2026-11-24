<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceVersionText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepEvidenceVersionsState } from "#lib/stores/iep-evidence-versions.svelte.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { VersionChange, versionLabel } from "#lib/utils/iep-evidence-versions.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";

  // The versions of the week: each save, submit and restore, two of them set side by side, and an older one written again while the week is
  // a draft.
  let { state: week }: { state: IepEvidenceWeekState } = $props();

  // svelte-ignore state_referenced_locally
  const versions = new IepEvidenceVersionsState(week.planId, week.week);
  const evidence = $derived(week.evidence);
  const comparison = $derived(versions.comparison);

  // The list is read again whenever the week is saved, so it is never behind the page.
  $effect(() => {
    void evidence?.version;
    void versions.load();
  });

  const ACTION: Record<"SAVED" | "SUBMITTED" | "RESTORED", IepEvidenceVersionText> = {
    SAVED: IepEvidenceVersionText.SAVED,
    SUBMITTED: IepEvidenceVersionText.SUBMITTED,
    RESTORED: IepEvidenceVersionText.RESTORED_ACTION,
  };
  const CHANGE: Record<VersionChange, IepEvidenceVersionText> = {
    [VersionChange.SAME]: IepEvidenceVersionText.SAME,
    [VersionChange.CHANGED]: IepEvidenceVersionText.CHANGED,
    [VersionChange.ADDED]: IepEvidenceVersionText.ADDED,
    [VersionChange.REMOVED]: IepEvidenceVersionText.REMOVED,
  };
  const TONE: Record<VersionChange, BadgeTone> = { [VersionChange.SAME]: BadgeTone.NEUTRAL, [VersionChange.CHANGED]: BadgeTone.INFO, [VersionChange.ADDED]: BadgeTone.SUCCESS, [VersionChange.REMOVED]: BadgeTone.WARNING };

  async function restore(number: number) {
    if (!evidence) return;
    if (await versions.restore(number, evidence.version)) await week.load(week.week);
  }
</script>

{#if versions.status === LoadStatus.OK && versions.items.length > 0}
  <section class="versions" aria-labelledby="evidence-versions-title">
    <h2 id="evidence-versions-title">{IepEvidenceVersionText.TITLE}</h2>
    <p class="hint">{IepEvidenceVersionText.COMPARE_HINT}</p>
    <ul class="list">
      {#each versions.items as item (item.version_number)}
        <li class="row" class:picked={versions.picked.includes(item.version_number)}>
          <label class="pick">
            <input type="checkbox" checked={versions.picked.includes(item.version_number)} onchange={() => versions.toggle(item.version_number)} />
            <span class="name">{versionLabel(item)}</span>
          </label>
          <Badge label={ACTION[item.action]} tone={item.action === "SUBMITTED" ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
          {#if item.version_number === versions.latest}<span class="latest">{IepEvidenceVersionText.LATEST}</span>{/if}
          <span class="who">{item.author.split("@")[0]}, {formatSchoolDateTime(item.created_at, SCHOOL_TIME_ZONE)}</span>
          {#if week.open && evidence?.can_write && item.version_number !== versions.latest}
            <Button label={IepEvidenceVersionText.RESTORE} variant={ButtonVariant.OUTLINE} loading={versions.restoring} onclick={() => restore(item.version_number)} />
          {/if}
        </li>
      {/each}
    </ul>

    {#if comparison}
      <div class="compare" role="region" aria-label={IepEvidenceVersionText.COMPARE}>
        <header class="head">
          <h3>{versionLabel(comparison.older)} / {versionLabel(comparison.newer)}</h3>
          <label class="only"><input type="checkbox" bind:checked={versions.onlyChanges} /> {IepEvidenceVersionText.ONLY_CHANGES}</label>
          <Button label={IepEvidenceVersionText.CLEAR} variant={ButtonVariant.GHOST} onclick={() => versions.clear()} />
        </header>
        {#if comparison.same && versions.onlyChanges}
          <p class="hint">{IepEvidenceVersionText.NO_CHANGES}</p>
        {:else}
          <table>
            <thead>
              <tr><th scope="col"></th><th scope="col">{IepEvidenceVersionText.BEFORE}</th><th scope="col">{IepEvidenceVersionText.AFTER}</th></tr>
            </thead>
            <tbody>
              {#each comparison.differences as difference (difference.id)}
                <tr class={difference.change.toLowerCase()}>
                  <th scope="row">
                    {#if difference.group}<span class="group">{difference.group}</span>{/if}
                    <span>{difference.label}</span>
                    <Badge label={CHANGE[difference.change]} tone={TONE[difference.change]} />
                  </th>
                  <td>{difference.before}</td>
                  <td>{difference.after}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </div>
    {/if}
  </section>
{/if}

<style lang="scss">
  .versions {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
    font-size: var(--text-sm);
  }

  h2,
  h3 {
    margin: 0;
    font-size: var(--text-base);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
  }

  .list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--color-border-subtle);

    &.picked {
      background: var(--color-primary-soft);
    }
  }

  .pick {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 7rem;
    cursor: pointer;

    input {
      accent-color: var(--color-primary);
    }
  }

  .name {
    font-weight: 600;
  }

  .latest {
    color: var(--color-primary);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .who {
    flex: 1 1 auto;
    color: var(--color-text-muted);
  }

  .compare {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);

    h3 {
      flex: 1 1 auto;
    }
  }

  .only {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);

    input {
      accent-color: var(--color-primary);
    }
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--space-2) var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
    text-align: left;
    vertical-align: top;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  th[scope="row"] {
    width: 30%;
    font-weight: 500;
  }

  thead th {
    color: var(--color-text-muted);
    font-weight: 500;
  }

  .group {
    display: block;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }

  .changed td:last-child,
  .added td:last-child {
    background: var(--color-primary-soft);
  }

  .removed td:first-of-type {
    background: var(--color-surface-sunken);
  }
</style>
