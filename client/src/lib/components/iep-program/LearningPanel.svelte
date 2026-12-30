<script lang="ts">
  import { Copy, Trash2 } from "@lucide/svelte";
  import { Button, IconButton, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { linesToCopy } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import LinesPanel from "./LinesPanel.svelte";

  // What is expected of the student over the semester, with how it is taught and assessed beside each other. A plan has one; an older plan
  // may hold more, each numbered and taken out with its icon. The strategies are often the instructional accommodations, so those can be copied.
  type Props = { items: IepProgramContent["GOALS"]["learning"]; editing?: boolean; instructional?: readonly string[] };

  let { items = $bindable(), editing = false, instructional = [] }: Props = $props();
  const several = $derived(items.length > 1);
  const LISTS = [
    { key: "strategies", title: IepProgramFieldText.EXPECTATION_STRATEGIES, addLabel: IepProgramText.ADD_LEARNING_STRATEGY, removeLabel: IepProgramText.REMOVE_LEARNING_STRATEGY, placeholder: IepProgramText.LEARNING_STRATEGY_PLACEHOLDER },
    { key: "assessments", title: IepProgramFieldText.EXPECTATION_ASSESSMENTS, addLabel: IepProgramText.ADD_ASSESSMENT_METHOD, removeLabel: IepProgramText.REMOVE_ASSESSMENT_METHOD, placeholder: IepProgramText.ASSESSMENT_METHOD_PLACEHOLDER },
  ] as const;
</script>

{#if editing}<p class="lead">{IepProgramText.LEARNING_LEAD}</p>{/if}
{#if items.length === 0}<p class="lead">{IepProgramText.NOTHING_YET}</p>{/if}
{#each items as item, index (index)}
  <section class="item" aria-label="{IepProgramFieldText.LEARNING}{several ? ` ${index + 1}` : ''}">
    {#if several}
      <div class="head">
        <h3>{IepProgramFieldText.LEARNING} {index + 1}</h3>
        {#if editing}<IconButton label="{IepProgramText.REMOVE} {IepProgramFieldText.LEARNING} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => items.splice(index, 1)} />{/if}
      </div>
    {/if}
    {#if editing}
      <Textarea id="program-expectation-{index}" label={IepProgramFieldText.EXPECTATION} rows={8} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.expectation} />
    {:else}
      <div class="words">
        <p class="kicker">{IepProgramFieldText.EXPECTATION}</p>
        <p class="sentence">{item.expectation}</p>
      </div>
    {/if}
    <div class="lists">
      {#each LISTS as { key, title, ...words } (key)}
        <div class="list">
          <div class="list-head" class:editing>
            <p class="title">{title}</p>
            {#if editing && key === "strategies"}
              {@const lines = linesToCopy(instructional, item.strategies)}
              <Button label={IepProgramText.COPY_ACCOMMODATIONS} title={IepProgramText.COPY_ACCOMMODATIONS_HINT} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} leading={Copy} disabled={lines.length === 0} onclick={() => (item.strategies = [...item.strategies, ...lines])} />
            {/if}
          </div>
          <LinesPanel id="program-expectation-{key}-{index}" {...words} max={LIMITS.IEP_PROGRAM_LINE_MAX} items={item[key]} onchange={editing ? (lines) => (item[key] = lines) : undefined} />
        </div>
      {/each}
    </div>
  </section>
{/each}

<style lang="scss">
  .lead,
  .title,
  .kicker,
  h3 {
    margin: 0;
    font-size: var(--text-sm);
  }

  .lead,
  .kicker {
    color: var(--color-text-muted);
  }

  .title,
  .kicker,
  h3 {
    font-weight: 600;
  }

  .item,
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .list {
    gap: var(--space-3);
  }

  .item + .item {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .head,
  .list-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  // Both titles on one line, the one with a button and the one without.
  .list-head.editing {
    flex-wrap: wrap;
    min-height: var(--control-height);
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .sentence {
    @include goal-sentence;
    color: var(--color-text);
  }

  .lists {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: var(--space-5);
    align-items: start;
  }
</style>
