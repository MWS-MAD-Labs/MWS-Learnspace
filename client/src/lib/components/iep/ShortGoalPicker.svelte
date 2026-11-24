<script lang="ts">
  import { Badge, InlineLoader, SearchInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepGoalPageText } from "#lib/constants/copy.ts";
  import { IepProgramStatus } from "#lib/constants/iep-program.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import type { ShortGoalPickerState } from "#lib/stores/iep-short-goals.svelte.ts";
  import { PROGRAM_STATUS_LABEL } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";

  type Short = IepProgramContent["GOALS"]["goals"][number]["short_goals"][number];

  // The short term goals of the IEP of the semester, ticked to write goals from: each one ticked is a goal of its own, ticked again it is taken back.
  type Props = {
    picker: ShortGoalPickerState;
    // The short term goals that goals of this plan already follow, and those the cards below are made from now.
    used: ReadonlySet<string>;
    ticked: ReadonlySet<string>;
    ontoggle: (short: Short) => void;
  };

  let { picker, used, ticked, ontoggle }: Props = $props();
</script>

<section class="picker" aria-labelledby="goal-start-title">
  <header class="head">
    <h2 id="goal-start-title">{IepGoalPageText.START_FROM}</h2>
    {#if picker.program}
      <p class="meta">
        {picker.program.semester.name}
        <Badge label={PROGRAM_STATUS_LABEL[picker.program.status]} tone={picker.program.status === IepProgramStatus.APPROVED ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
      </p>
    {/if}
  </header>

  {#if picker.status === LoadStatus.LOADING}
    <InlineLoader label={IepGoalPageText.LOADING} />
  {:else if !picker.program || !picker.hasShortGoals}
    <p class="muted">{IepGoalPageText.NO_PROGRAM}</p>
  {:else}
    <p class="muted">{IepGoalPageText.CHOOSE}</p>
    <SearchInput id="goal-search" label={IepGoalPageText.SEARCH} placeholder={IepGoalPageText.SEARCH} maxlength={100} clearLabel={IepGoalPageText.SEARCH} value={picker.query} oninput={(value) => (picker.query = value)} onclear={() => (picker.query = "")} />
    <div class="list">
      {#each picker.groups as goal (goal.id)}
        <div class="long">
          <p class="kicker"><span class="tag">{goal.number}</span>{goal.area}</p>
          <ul>
            {#each goal.short_goals as short (short.id)}
              <li>
                <label class="short" class:chosen={ticked.has(short.id)} class:used={used.has(short.id) && !ticked.has(short.id)}>
                  <input type="checkbox" checked={ticked.has(short.id)} onchange={() => ontoggle(short)} />
                  <span class="number">{short.number}</span>
                  <span class="text">{short.statement}</span>
                  <span class="notes">
                    {#if used.has(short.id) && !ticked.has(short.id)}{IepGoalPageText.IN_PLAN}{:else}{IepGoalPageText.STRATEGIES}: {short.strategies.length}{/if}
                  </span>
                </label>
              </li>
            {/each}
          </ul>
        </div>
      {:else}
        <p class="muted">{IepGoalPageText.NO_MATCH}</p>
      {/each}
    </div>
  {/if}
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

  // A tickable row; ticked it has the soft block and the burgundy edge a goal has elsewhere.
  .short {
    display: grid;
    grid-template-columns: auto 2.25rem minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--space-3);
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-inline-start: 4px solid transparent;
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    cursor: pointer;

    &:hover {
      background: var(--color-surface-sunken);
    }

    &.chosen {
      border-color: var(--color-border-subtle);
      border-inline-start-color: var(--color-primary);
      background: var(--color-primary-soft);
    }

    &.used .text,
    &.used .number {
      color: var(--color-text-muted);
    }

    input {
      width: 1.05rem;
      height: 1.05rem;
      margin-top: 0.15rem;
      accent-color: var(--color-primary);
      cursor: pointer;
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
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    white-space: nowrap;
  }
</style>
