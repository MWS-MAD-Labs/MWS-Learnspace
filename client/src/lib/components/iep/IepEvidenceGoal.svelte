<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import { Badge, IconButton, PointList, SegmentedControl, Textarea } from "#lib/components/ui/index.ts";
  import { IepEvidenceFormText, IepEvidenceText, IepRevisionText } from "#lib/constants/copy.ts";
  import { IepRevisionTarget } from "#lib/constants/iep.ts";
  import { BadgeTone, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { FIELD_LIMIT, GoalAfterWeek, SCORES, WeeklySection, canAchieve, entryErrors, scoreChoiceLabel, scoreName, type EntryForm } from "#lib/utils/iep-evidence.ts";
  import type { EvidenceEntry } from "#lib/validation/iep-evidence.ts";
  import GoalTag from "./GoalTag.svelte";
  import RevisionMark from "./RevisionMark.svelte";

  type Props = {
    goalId: string;
    // Goal 1, Goal 2: which goal this is. A goal reached in an earlier week has none to show.
    number?: number;
    title: string;
    // The points of the goal after the first, which is the title.
    goalRest?: string[];
    // The entry saved for this goal in this week, if any.
    entry: EvidenceEntry | null;
    // Present while the caller can write this goal in this week.
    form?: EntryForm;
    // Why there is nothing to write, when there is not.
    note?: string;
    state: IepEvidenceWeekState;
  };

  let { goalId, number, title, goalRest = [], entry, form, note, state }: Props = $props();

  const editing = $derived(form !== undefined && state.isEditing(goalId));
  const errors = $derived(form && state.touched ? entryErrors(form) : {});
  const scoreOptions = SCORES.map((score) => ({ value: score, label: scoreChoiceLabel(score) }));

  const shown = $derived(
    entry
      ? [
          { label: IepEvidenceFormText.STRATEGY_LABEL, value: entry.strategy_support, target: IepRevisionTarget.STRATEGY },
          { label: IepEvidenceFormText.RESPONSE_LABEL, value: entry.response_outcome, target: IepRevisionTarget.RESPONSE },
        ]
      : [],
  );
</script>

<article class="goal" aria-labelledby="evidence-goal-{goalId}">
  <header class="head">
    <div class="title">
      {#if number !== undefined}<GoalTag {number} />{/if}
      <p class="summary">
        {#if entry}
          <Badge label="{IepEvidenceText.SCORE} {entry.score} ({scoreName(entry.score)})" tone={BadgeTone.PRIMARY} />
          {#if entry.achievement_confirmed}<span class="achieved">{IepEvidenceText.ACHIEVED}</span>{/if}
        {/if}
      </p>
    </div>
    <div class="tools">
      {#if !state.isEditingSection(WeeklySection.GOALS)}
        <!-- Read: the pencil of the section opens the goals. -->
      {:else if editing}
        <span class="remove"><IconButton label={IepEvidenceText.REMOVE_ENTRY} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.removeEntry(goalId)} /></span>
      {:else if form}
        <IconButton label={IepEvidenceText.ADD_ENTRY} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={state.notStarted} onclick={() => state.edit(goalId)} />
      {/if}
    </div>
  </header>

  <div class="words">
    <h3 id="evidence-goal-{goalId}">{title}</h3>
    {#if goalRest.length > 0}<PointList points={goalRest} />{/if}
  </div>

  <div class="body" id="evidence-body-{goalId}">
      {#if editing && form}
        <div class="fields">
          <div class="score">
            <SegmentedControl id="evidence-score-{goalId}" legend={IepEvidenceFormText.SCORE_LABEL} hideLegend={false} required options={scoreOptions} value={form.score === "" ? undefined : form.score} error={errors.score} onchange={(value) => state.setField(goalId, "score", value)} />
            <RevisionMark target={IepRevisionTarget.SCORE} refId={goalId} label={IepRevisionText.FIELD_SCORE} />
          </div>
          <div class="status">
            <SegmentedControl
              id="evidence-status-{goalId}"
              legend={IepEvidenceFormText.STATUS_LABEL}
              hideLegend={false}
              options={[
                { value: GoalAfterWeek.ACTIVE, label: IepEvidenceFormText.KEEP_ACTIVE },
                { value: GoalAfterWeek.ACHIEVED, label: IepEvidenceFormText.MARK_ACHIEVED, disabled: !canAchieve(form.score) },
              ]}
              value={form.achieved ? GoalAfterWeek.ACHIEVED : GoalAfterWeek.ACTIVE}
              onchange={(value) => state.setAchieved(goalId, value === GoalAfterWeek.ACHIEVED)}
            />
            <p class="hint">{IepEvidenceFormText.STATUS_HINT}</p>
          </div>
          <Textarea id="evidence-strategy-{goalId}" rows={5} label={IepEvidenceFormText.STRATEGY_LABEL} maxlength={FIELD_LIMIT.strategy_support} value={form.strategy_support} error={errors.strategy_support} oninput={(value) => state.setField(goalId, "strategy_support", value)} />
          <RevisionMark target={IepRevisionTarget.STRATEGY} refId={goalId} label={IepRevisionText.FIELD_STRATEGY} />
          <Textarea id="evidence-response-{goalId}" rows={5} label={IepEvidenceFormText.RESPONSE_LABEL} maxlength={FIELD_LIMIT.response_outcome} value={form.response_outcome} error={errors.response_outcome} oninput={(value) => state.setField(goalId, "response_outcome", value)} />
          <RevisionMark target={IepRevisionTarget.RESPONSE} refId={goalId} label={IepRevisionText.FIELD_RESPONSE} />
        </div>
      {:else if entry}
        <div class="read">
          <RevisionMark target={IepRevisionTarget.SCORE} refId={goalId} label={IepRevisionText.FIELD_SCORE} />
          <dl>
            {#each shown as item (item.label)}
              <div>
                <dt>{item.label}</dt>
                <dd>
                  {item.value}
                  <RevisionMark target={item.target} refId={goalId} label={item.label} />
                </dd>
              </div>
            {/each}
          </dl>
          <p class="muted">{IepEvidenceText.AUTHOR} {entry.author}</p>
        </div>
      {:else}
        <p class="muted">{note ?? (form ? IepEvidenceText.NO_ENTRY_YET : IepEvidenceText.NO_ENTRY)}</p>
      {/if}
  </div>
</article>

<style lang="scss">
  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    font-size: var(--text-sm);

  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  // The goal is the point of the card: its words are large and dark on a soft block, and what is written about it comes under it.
  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    padding: var(--space-3) var(--space-4);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  h3 {
    @include goal-sentence;
  }

  .words :global(ul) {
    max-width: none;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1.5;
  }

  .read p {
    margin: 0;
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .title {
    display: flex;
    flex: 1 1 18rem;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  .summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
  }

  .remove {
    display: inline-flex;
    color: var(--color-text-muted);

    &:hover,
    &:focus-within {
      color: var(--color-danger);
    }
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .status {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .score {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-4);
  }

  .read {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .achieved {
    color: var(--color-success);
    font-weight: 600;
  }

  dl {
    @include iep-detail-list;

    dd {
      color: var(--color-primary);
      font-size: var(--text-sm);
    }
  }
</style>
