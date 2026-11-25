<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceVersionText } from "#lib/constants/copy.ts";
  import IepVersionRestoreDialog from "./IepVersionRestoreDialog.svelte";
  import { IepEvidenceVersionAction } from "#lib/constants/iep.ts";
  import { BadgeTone, ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepEvidenceVersionsState } from "#lib/stores/iep-evidence-versions.svelte.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { VersionChange, versionNames } from "#lib/utils/iep-evidence-versions.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";

  // The versions of the week: each save, submit and restore, two of them set side by side, and an older one written again while the week is
  // a draft.
  let { state: week }: { state: IepEvidenceWeekState } = $props();

  // svelte-ignore state_referenced_locally
  const versions = new IepEvidenceVersionsState(week.planId, week.week);
  const evidence = $derived(week.evidence);
  const comparison = $derived(versions.comparison);
  const names = $derived(versionNames(versions.items));
  const versionLabel = (item: { version_number: number }) => names.get(item.version_number) ?? "";

  // The list is read again whenever the week is saved, so it is never behind the page.
  $effect(() => {
    void evidence?.version;
    void versions.load();
  });

  const ACTION: Record<IepEvidenceVersionAction, IepEvidenceVersionText> = {
    [IepEvidenceVersionAction.SAVED]: IepEvidenceVersionText.SAVED,
    [IepEvidenceVersionAction.SUBMITTED]: IepEvidenceVersionText.SUBMITTED,
    [IepEvidenceVersionAction.RESTORED]: IepEvidenceVersionText.RESTORED_ACTION,
  };
  const CHANGE: Record<VersionChange, IepEvidenceVersionText> = {
    [VersionChange.SAME]: IepEvidenceVersionText.SAME,
    [VersionChange.CHANGED]: IepEvidenceVersionText.CHANGED,
    [VersionChange.ADDED]: IepEvidenceVersionText.ADDED,
    [VersionChange.REMOVED]: IepEvidenceVersionText.REMOVED,
  };
  const TONE: Record<VersionChange, BadgeTone> = { [VersionChange.SAME]: BadgeTone.NEUTRAL, [VersionChange.CHANGED]: BadgeTone.INFO, [VersionChange.ADDED]: BadgeTone.SUCCESS, [VersionChange.REMOVED]: BadgeTone.WARNING };

  async function restore() {
    if (evidence && (await versions.confirmRestore(evidence.version))) await week.load(week.week);
  }
</script>

{#if versions.status === LoadStatus.OK && versions.items.length === 0}
  <p class="hint">{IepEvidenceVersionText.NONE}</p>
{:else if versions.status === LoadStatus.OK}
  <div class="versions">
    <p class="hint">{IepEvidenceVersionText.COMPARE_HINT}</p>
    <table class="history">
      <thead>
        <tr>
          <th scope="col">{IepEvidenceVersionText.COLUMN_VERSION}</th>
          <th scope="col">{IepEvidenceVersionText.COLUMN_ACTION}</th>
          <th scope="col">{IepEvidenceVersionText.COLUMN_BY}</th>
          <th scope="col">{IepEvidenceVersionText.COLUMN_DATE}</th>
          <th scope="col"><span class="visually-hidden">{IepEvidenceVersionText.COMPARE}</span></th>
        </tr>
      </thead>
      <tbody>
        {#each versions.items as item (item.version_number)}
          <tr class:active={versions.compared === item.version_number}>
            <th scope="row">
              <span class="name">{versionLabel(item)}</span>
              {#if item.version_number === versions.latest}<Badge label={IepEvidenceVersionText.LATEST} dot={false} compact />{/if}
            </th>
            <td>{ACTION[item.action]}</td>
            <td>{item.author.split("@")[0]}</td>
            <td>{formatSchoolDateTime(item.created_at, SCHOOL_TIME_ZONE)}</td>
            <td class="tools">
              {#if versions.items.length > 1}
                <Button
                  label={IepEvidenceVersionText.COMPARE}
                  variant={ButtonVariant.LINK}
                  size={ButtonSize.COMPACT}
                  ariaLabel="{IepEvidenceVersionText.COMPARE} {versionLabel(item)}"
                  onclick={() => versions.compare(item.version_number)}
                />
              {/if}
              {#if week.open && evidence?.can_write && item.version_number !== versions.latest}
                <Button label={IepEvidenceVersionText.RESTORE} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} ariaLabel="{IepEvidenceVersionText.RESTORE} {versionLabel(item)}" onclick={() => versions.previewRestore(item.version_number)} />
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>

    {#if comparison}
      <div class="compare" role="region" aria-label={IepEvidenceVersionText.COMPARE}>
        <header class="head">
          <h3>{versionLabel(comparison.older)} {IepEvidenceVersionText.TO} {versionLabel(comparison.newer)}</h3>
          <Button label={versions.showAll ? IepEvidenceVersionText.SHOW_CHANGES : IepEvidenceVersionText.SHOW_ALL} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => (versions.showAll = !versions.showAll)} />
          <Button label={IepEvidenceVersionText.CLOSE} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => versions.clear()} />
        </header>
        {#if comparison.same && !versions.showAll}
          <p class="hint">{IepEvidenceVersionText.NO_CHANGES}</p>
        {:else}
          <table class="changes">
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
  </div>
{/if}

<IepVersionRestoreDialog {versions} onrestore={restore} />

<style lang="scss">
  .versions {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  h3 {
    margin: 0;
    font-size: var(--text-base);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--space-2) var(--space-3);
    text-align: left;
    vertical-align: top;
  }

  .history thead th {
    color: var(--color-text-muted);
    font-weight: 500;
    border-bottom: 1px solid var(--color-border);
  }

  .history tbody tr {
    border-bottom: 1px solid var(--color-border-subtle);

    &.active {
      background: var(--color-primary-soft);
      box-shadow: inset 3px 0 0 var(--color-primary);
    }
  }

  .history th[scope="row"] {
    white-space: nowrap;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-1);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .name {
    margin-inline-end: var(--space-2);
    font-weight: 600;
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

  .changes th,
  .changes td {
    border-top: 1px solid var(--color-border-subtle);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .changes th[scope="row"] {
    width: 30%;
    font-weight: 500;
  }

  .changes thead th {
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
