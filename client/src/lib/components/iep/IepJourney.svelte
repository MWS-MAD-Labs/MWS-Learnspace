<script lang="ts">
  import { Card } from "#lib/components/ui/index.ts";
  import { IepJourneyText } from "#lib/constants/copy.ts";
  import { JourneyState, type JourneyStep } from "#lib/utils/iep.ts";

  // The way through the IEP, step by step, with where each stands. The Overview shows it while the plan is not ready; a page that is not
  // open yet shows it to say what comes first.
  let { steps, title = IepJourneyText.TITLE }: { steps: readonly JourneyStep[]; title?: string } = $props();

  const WORD: Record<JourneyState, IepJourneyText> = {
    [JourneyState.DONE]: IepJourneyText.STATE_DONE,
    [JourneyState.NOW]: IepJourneyText.STATE_NOW,
    [JourneyState.LOCKED]: IepJourneyText.STATE_LOCKED,
  };
</script>

<Card>
  <section class="journey" aria-labelledby="iep-journey-title">
    <h2 id="iep-journey-title">{title}</h2>
    <ol>
      {#each steps as step, index (step.title)}
        <li class={step.state}>
          <span class="number">{index + 1}</span>
          <span class="what">
            <span class="name">{step.title}</span>
            <span class="detail">{step.detail}</span>
          </span>
          <span class="state">{WORD[step.state]}</span>
        </li>
      {/each}
    </ol>
  </section>
</Card>

<style lang="scss">
  .journey {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  ol {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 1.5rem minmax(0, 1fr) auto;
    align-items: baseline;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .number {
    color: var(--color-primary);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .what {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .name {
    font-weight: 600;
  }

  .detail,
  .state {
    color: var(--color-text-muted);
  }

  .state {
    font-size: var(--text-xs);
  }

  li.now .state {
    color: var(--color-primary);
    font-weight: 600;
  }

  li.locked .name {
    color: var(--color-text-muted);
  }
</style>
