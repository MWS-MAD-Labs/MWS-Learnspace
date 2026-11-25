<script lang="ts">
  import { Badge, Button, Dialog } from "#lib/components/ui/index.ts";
  import { IepEvidenceVersionText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepEvidenceVersionsState } from "#lib/stores/iep-evidence-versions.svelte.ts";
  import { VersionChange } from "#lib/utils/iep-evidence-versions.ts";

  // Before an older version is written again: what the week will read like, which version it becomes, and that nothing is lost.
  let { versions, onrestore }: { versions: IepEvidenceVersionsState; onrestore: () => void } = $props();

  const chosen = $derived(versions.previewing === null ? "" : (versions.names.get(versions.previewing) ?? ""));
  const changes = $derived(versions.restoreChanges ?? []);
  const CHANGE: Record<VersionChange, IepEvidenceVersionText> = {
    [VersionChange.SAME]: IepEvidenceVersionText.SAME,
    [VersionChange.CHANGED]: IepEvidenceVersionText.CHANGED,
    [VersionChange.ADDED]: IepEvidenceVersionText.ADDED,
    [VersionChange.REMOVED]: IepEvidenceVersionText.REMOVED,
  };
  const TONE: Record<VersionChange, BadgeTone> = { [VersionChange.SAME]: BadgeTone.NEUTRAL, [VersionChange.CHANGED]: BadgeTone.INFO, [VersionChange.ADDED]: BadgeTone.SUCCESS, [VersionChange.REMOVED]: BadgeTone.WARNING };
</script>

<Dialog id="iep-version-restore" title="{IepEvidenceVersionText.RESTORE} {chosen}?" open={versions.previewing !== null} onclose={() => versions.closePreview()}>
  <div class="preview">
    <p class="summary">{IepEvidenceVersionText.RESTORE_PREVIEW} <strong>{versions.resultName}</strong>, {IepEvidenceVersionText.RESTORE_KEPT}</p>
    {#if changes.length === 0}
      <p class="summary">{IepEvidenceVersionText.RESTORE_SAME}</p>
    {:else}
      <table>
        <thead>
          <tr><th scope="col"></th><th scope="col">{IepEvidenceVersionText.NOW}</th><th scope="col">{IepEvidenceVersionText.AFTER_RESTORE}</th></tr>
        </thead>
        <tbody>
          {#each changes as change (change.id)}
            <tr>
              <th scope="row">
                {#if change.group}<span class="group">{change.group}</span>{/if}
                <span>{change.label}</span>
                <Badge label={CHANGE[change.change]} tone={TONE[change.change]} />
              </th>
              <td>{change.before}</td>
              <td>{change.after}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
  {#snippet footer()}
    <Button label={IepEvidenceVersionText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => versions.closePreview()} />
    <Button label={IepEvidenceVersionText.RESTORE} loading={versions.restoring} onclick={onrestore} />
  {/snippet}
</Dialog>

<style lang="scss">
  .preview {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .summary {
    margin: 0;
    color: var(--color-text-muted);
  }

  strong {
    color: var(--color-primary);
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

  thead th {
    color: var(--color-text-muted);
    font-weight: 500;
  }

  th[scope="row"] {
    width: 30%;
    font-weight: 500;
  }

  .group {
    display: block;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }
</style>
