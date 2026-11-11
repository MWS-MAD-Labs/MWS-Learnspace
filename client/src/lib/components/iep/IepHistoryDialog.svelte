<script lang="ts">
  import { Button, Dialog, PointList } from "#lib/components/ui/index.ts";
  import { IepFormText, IepText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { state }: { state: IepDesignState } = $props();

  const goal = $derived(state.history);
  const versions = $derived(goal ? [goal.current, ...goal.history] : []);
</script>

<Dialog id="iep-history" title={IepFormText.HISTORY_TITLE} open={goal !== null} onclose={() => state.closeHistory()} wide>
  <ol class="versions">
    {#each versions as version (version.id)}
      <li>
        <h3>{IepText.VERSION} {version.version}</h3>
        <p class="muted">{version.created_by}, {shortDateLabel(version.created_at.slice(0, 10))}</p>
        <div class="goal-text"><PointList points={version.goal_points} /></div>
        <dl>
          <div><dt>{IepText.STRATEGY}</dt><dd><PointList points={version.strategy_points} /></dd></div>
          <div><dt>{IepText.CRITERIA}</dt><dd><PointList points={version.criteria_points} /></dd></div>
          <div><dt>{IepText.EFFECTIVE}</dt><dd>{IepText.FROM} {shortDateLabel(version.effective_from)} {version.effective_to ? `${IepText.UNTIL} ${shortDateLabel(version.effective_to)}` : IepText.OPEN_ENDED}</dd></div>
        </dl>
      </li>
    {/each}
  </ol>
  {#snippet footer()}
    <Button label={IepFormText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={() => state.closeHistory()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .versions {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
    overflow-wrap: anywhere;
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  p {
    margin: var(--space-1) 0 0;
    white-space: pre-line;
  }

  .goal-text {
    font-size: var(--text-sm);
    font-weight: 600;
  }

  dl {
    @include iep-detail-list;
    margin-top: var(--space-3);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
