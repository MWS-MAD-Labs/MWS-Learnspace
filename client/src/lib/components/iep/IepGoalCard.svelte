<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { IepText } from "#lib/constants/copy.ts";
  import { IepGoalStatus } from "#lib/constants/iep.ts";
  import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { GOAL_STATUS_LABEL } from "#lib/utils/iep.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import type { IepGoal } from "#lib/validation/iep.ts";

  let { goal, state, canWrite, canManage }: { goal: IepGoal; state: IepDesignState; canWrite: boolean; canManage: boolean } = $props();

  const current = $derived(goal.current);
  const active = $derived(goal.status === IepGoalStatus.ACTIVE);
</script>

<article class="goal" aria-labelledby="goal-{goal.id}">
  <header class="head">
    <h3 id="goal-{goal.id}">{current.goal_text}</h3>
    <div class="meta">
      <Badge label={GOAL_STATUS_LABEL[goal.status]} tone={active ? BadgeTone.INFO : BadgeTone.SUCCESS} />
      <span class="muted">{IepText.VERSION} {current.version}</span>
    </div>
  </header>
  <dl>
    <div>
      <dt>{IepText.STRATEGY}</dt>
      <dd>{current.strategy_support}</dd>
    </div>
    <div>
      <dt>{IepText.CRITERIA}</dt>
      <dd>{current.success_criteria}</dd>
    </div>
    <div>
      <dt>{IepText.EFFECTIVE}</dt>
      <dd>{IepText.FROM} {shortDateLabel(current.effective_from)} {current.effective_to ? `${IepText.UNTIL} ${shortDateLabel(current.effective_to)}` : IepText.OPEN_ENDED}</dd>
    </div>
    <div>
      <dt>{IepText.OWNERS}</dt>
      <dd>
        {#if current.owners.length === 0}
          <span class="muted">{IepText.NO_OWNER}</span>
        {:else}
          <ul class="owners">
            {#each current.owners as owner (owner.person_id)}
              <li>{owner.name}</li>
            {/each}
          </ul>
        {/if}
      </dd>
    </div>
  </dl>
  <div class="actions">
    {#if canWrite && active}
      <Button label={IepText.NEW_VERSION} variant={ButtonVariant.OUTLINE} onclick={() => state.openRevise(goal)} />
    {/if}
    {#if canManage && !active}
      <Button label={IepText.REOPEN} variant={ButtonVariant.OUTLINE} onclick={() => state.openReopen(goal)} />
    {/if}
    {#if goal.history.length > 0}
      <Button label={IepText.HISTORY} variant={ButtonVariant.GHOST} onclick={() => state.openHistory(goal)} />
    {/if}
  </div>
</article>

<style lang="scss">
  .goal {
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
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h3 {
    flex: 1 1 18rem;
    margin: 0;
    font-size: var(--text-md);
    overflow-wrap: anywhere;
  }

  .meta {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  dl {
    display: grid;
    gap: var(--space-2);
    margin: 0;
  }

  dl div {
    display: grid;
    grid-template-columns: 11rem minmax(0, 1fr);
    gap: var(--space-3);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
  }

  dt,
  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }

  .owners {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
