<script lang="ts">
  import { tick } from "svelte";
  import { AddButton, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { isShortGoalFinished, isStrategyFinished, strategyCount } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import FoldRow from "./FoldRow.svelte";

  // One short term goal of the goal being edited, and under it the strategies that belong to it.
  type Props = { state: IepProgramState; short: IepProgramContent["GOALS"]["goals"][number]["short_goals"][number]; index: number };

  let { state: program, short = $bindable(), index }: Props = $props();
  const number = $derived(`${program.goal + 1}.${index + 1}`);
  const id = $derived(`program-short-${program.goal}-${index}`);

  const addStrategy = async () => {
    program.addStrategy(index);
    await tick();
    document.getElementById(`${id}-strategy-${program.openStrategy}-title`)?.focus();
  };
</script>

<FoldRow
  {id}
  level={4}
  {number}
  name={IepProgramFieldText.SHORT_GOAL}
  text={short.statement}
  aside={strategyCount(short.strategies.length)}
  finished={isShortGoalFinished(short)}
  open={program.openShort === index}
  removeLabel="{IepProgramText.REMOVE} {IepProgramFieldText.SHORT_GOAL} {number}"
  ontoggle={() => program.openShortGoal(program.openShort === index ? -1 : index)}
  onremove={() => program.dropShortGoal(index)}
>
  <Textarea id="{id}-text" label={IepProgramFieldText.SHORT_GOAL_TEXT} rows={2} maxlength={LIMITS.IEP_PROGRAM_SHORT_GOAL_MAX} bind:value={short.statement} />
  <div class="head">
    <p class="title">{IepProgramFieldText.STRATEGIES_OF} {number} <span class="count">{short.strategies.length}/{LIMITS.IEP_PROGRAM_STRATEGIES_MAX}</span></p>
    <AddButton label="{IepProgramText.ADD_STRATEGY} {number}" size={ButtonSize.COMPACT} disabled={short.strategies.length >= LIMITS.IEP_PROGRAM_STRATEGIES_MAX} onclick={addStrategy} />
  </div>
  {#if short.strategies.length > 0}
    <div class="list">
      {#each short.strategies as strategy, at (at)}
        <FoldRow
          id="{id}-strategy-{at}"
          level={5}
          number={String(at + 1)}
          name={IepProgramFieldText.STRATEGY}
          text={strategy.title}
          finished={isStrategyFinished(strategy)}
          open={program.openStrategy === at}
          removeLabel="{IepProgramText.REMOVE} {IepProgramFieldText.STRATEGY} {number}.{at + 1}"
          ontoggle={() => (program.openStrategy = program.openStrategy === at ? -1 : at)}
          onremove={() => program.dropStrategy(index, at)}
        >
          <TextInput id="{id}-strategy-{at}-title" label={IepProgramFieldText.STRATEGY_TITLE} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={strategy.title} />
          <Textarea id="{id}-strategy-{at}-text" label={IepProgramFieldText.STRATEGY_TEXT} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={strategy.description} />
        </FoldRow>
      {/each}
    </div>
  {/if}
</FoldRow>

<style lang="scss">
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .count {
    margin-inline-start: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }

  .list {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }
</style>
