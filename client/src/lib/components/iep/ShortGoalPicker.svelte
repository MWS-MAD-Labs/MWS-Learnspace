<script lang="ts">
  import { Badge, Button, InlineLoader, SearchInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepGoalPageText, IepProgramStatusLabel } from "#lib/constants/copy.ts";
  import { IepProgramStatus } from "#lib/constants/iep-program.ts";
  import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ShortGoalPickerState } from "#lib/stores/iep-short-goals.svelte.ts";
  import { PROGRAM_STATUS_LABEL } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";

  type Short = IepProgramContent["GOALS"]["goals"][number]["short_goals"][number];

  // The short term goals of the IEP of the semester, to start a goal from one: its words and its strategies fill the form.
  type Props = {
    picker: ShortGoalPickerState;
    // The short term goals that goals of this plan already follow, and the one this form follows now.
    used: ReadonlySet<string>;
    selected: string | null;
    onpick: (short: Short) => void;
    onwrite: () => void;
  };

  let { picker, used, selected, onpick, onwrite }: Props = $props();
</script>

<section class="picker" aria-labelledby="goal-start-title">
  <header class="head">
    <h2 id="goal-start-title">{IepGoalPageText.START_FROM}</h2>
    {#if picker.program}
      <p class="meta">
        {picker.program.semester.name}
        <Badge label={PROGRAM_STATUS_LABEL[picker.program.status] ?? IepProgramStatusLabel.DRAFT} tone={picker.program.status === IepProgramStatus.APPROVED ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
      </p>
    {/if}
  </header>

  {#if picker.status === LoadStatus.LOADING}
    <InlineLoader label={IepGoalPageText.LOADING} />
  {:else if !picker.program || !picker.hasShortGoals}
    <p class="muted">{IepGoalPageText.NO_PROGRAM}</p>
  {:else}
    <p class="muted">{IepGoalPageText.START_HINT}</p>
    <SearchInput id="goal-search" label={IepGoalPageText.SEARCH} placeholder={IepGoalPageText.SEARCH} maxlength={100} clearLabel={IepGoalPageText.SEARCH} value={picker.query} oninput={(value) => (picker.query = value)} onclear={() => (picker.query = "")} />
    <div class="list">
      {#each picker.groups as goal (goal.id)}
        <div class="long">
          <p class="kicker"><span class="tag">{goal.number}</span>{goal.area}</p>
          <ul>
            {#each goal.short_goals as short (short.id)}
              <li>
                <button type="button" class="short" class:chosen={selected === short.id} aria-pressed={selected === short.id} onclick={() => onpick(short)}>
                  <span class="number">{short.number}</span>
                  <span class="text">{short.statement}</span>
                  <span class="notes">
                    {short.strategies.length} {short.strategies.length === 1 ? IepGoalPageText.STRATEGIES_ONE : IepGoalPageText.STRATEGIES_MANY}
                    {#if selected === short.id}<Badge label={IepGoalPageText.FOLLOWING} tone={BadgeTone.PRIMARY} dot={false} />{:else if used.has(short.id)}<Badge label={IepGoalPageText.USED} tone={BadgeTone.NEUTRAL} dot={false} />{/if}
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        </div>
      {:else}
        <p class="muted">{IepGoalPageText.NO_MATCH}</p>
      {/each}
    </div>
  {/if}
  <span class="own"><Button label={IepGoalPageText.WRITE_OWN} variant={ButtonVariant.OUTLINE} onclick={onwrite} /></span>
</section>

<style lang="scss">
  .picker {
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
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .meta {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    max-height: 24rem;
    overflow-y: auto;
    padding-right: var(--space-1);
  }

  .long ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: var(--space-2) 0 0;
    padding: 0;
    list-style: none;
  }

  .kicker {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 700;
  }

  .tag {
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-primary);
    color: var(--color-text-inverse);
    line-height: 1.5rem;
  }

  .short {
    display: grid;
    grid-template-columns: 2.75rem minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--color-surface-sunken);
    }

    &.chosen {
      border-color: var(--color-primary);
      background: var(--color-primary-soft);
    }

    &:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
  }

  .number {
    color: var(--color-primary);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .text {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .notes {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    white-space: nowrap;
  }

  .own {
    align-self: flex-start;
  }
</style>
