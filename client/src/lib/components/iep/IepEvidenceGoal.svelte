<script lang="ts">
  import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from "@lucide/svelte";
  import { Badge, IconButton, PointList, RadioGroup, Select, Textarea } from "#lib/components/ui/index.ts";
  import { IepEvidenceFormText, IepEvidenceText, IepText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { FIELD_LIMIT, GoalAfterWeek, SCORES, canAchieve, entryErrors, type EntryForm } from "#lib/utils/iep-evidence.ts";
  import type { EvidenceEntry } from "#lib/validation/iep-evidence.ts";

  type Props = {
    goalId: string;
    title: string;
    // The points of the goal after the first, which is the title.
    goalRest?: string[];
    criteria?: string[];
    // The entry saved for this goal in this week, if any.
    entry: EvidenceEntry | null;
    // Present while the caller can write this goal in this week.
    form?: EntryForm;
    // Why there is nothing to write, when there is not.
    note?: string;
    state: IepEvidenceWeekState;
  };

  let { goalId, title, goalRest = [], criteria = [], entry, form, note, state }: Props = $props();

  const expanded = $derived(state.isExpanded(goalId));
  const editing = $derived(form !== undefined && state.isEditing(goalId));
  const errors = $derived(form && state.touched ? entryErrors(form) : {});
  const scoreOptions = SCORES.map((score) => ({ value: score, label: score }));

  const shown = $derived(
    entry
      ? [
          { label: IepEvidenceFormText.STRATEGY_LABEL, value: entry.strategy_support },
          { label: IepEvidenceFormText.RESPONSE_LABEL, value: entry.response_outcome },
          { label: IepEvidenceFormText.STRENGTHS_LABEL, value: entry.strengths },
          { label: IepEvidenceFormText.SUPPORT_NEEDS_LABEL, value: entry.support_needs },
          { label: IepEvidenceFormText.HOME_SCHOOL_LABEL, value: entry.home_school_connection },
          ...(entry.activity ? [{ label: IepEvidenceText.ACTIVITY, value: entry.activity }] : []),
          ...(entry.setting ? [{ label: IepEvidenceText.SETTING, value: entry.setting }] : []),
          ...(entry.frequency ? [{ label: IepEvidenceText.FREQUENCY, value: entry.frequency }] : []),
        ]
      : [],
  );
</script>

<article class="goal" aria-labelledby="evidence-goal-{goalId}">
  <header class="head">
    <div class="title">
      <h3 id="evidence-goal-{goalId}">{title}</h3>
      <p class="summary">
        {#if entry}
          <Badge label="{IepEvidenceText.SCORE} {entry.score}" tone={BadgeTone.PRIMARY} />
          {#if entry.achievement_confirmed}<span class="achieved">{IepEvidenceText.ACHIEVED}</span>{/if}
        {:else}
          <span class="muted">{form || !note ? IepEvidenceText.NO_ENTRY_YET : note}</span>
        {/if}
      </p>
    </div>
    <div class="tools">
      {#if editing}
        <span class="remove"><IconButton label={IepEvidenceText.REMOVE_ENTRY} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.removeEntry(goalId)} /></span>
      {:else if form && entry}
        <IconButton label={IepEvidenceText.EDIT_ENTRY} icon={Pencil} variant={ButtonVariant.DEFAULT} size={IconButtonSize.COMPACT} disabled={state.notStarted} onclick={() => state.edit(goalId)} />
      {:else if form}
        <IconButton label={IepEvidenceText.ADD_ENTRY} icon={Plus} variant={ButtonVariant.DEFAULT} size={IconButtonSize.COMPACT} disabled={state.notStarted} onclick={() => state.edit(goalId)} />
      {/if}
      <IconButton
        label={expanded ? IepEvidenceText.HIDE_DETAILS : IepEvidenceText.SHOW_DETAILS}
        icon={expanded ? ChevronUp : ChevronDown}
        variant={ButtonVariant.GHOST}
        size={IconButtonSize.COMPACT}
        expanded={expanded}
        controls="evidence-body-{goalId}"
        onclick={() => state.toggle(goalId)}
      />
    </div>
  </header>

  {#if expanded}
    <div class="body" id="evidence-body-{goalId}">
      {#if goalRest.length > 0}
        <div class="criteria"><PointList points={goalRest} /></div>
      {/if}
      {#if criteria.length > 0}
        <div class="criteria"><span class="muted">{IepText.CRITERIA}:</span><PointList points={criteria} /></div>
      {/if}
      {#if editing && form}
        <div class="fields">
          <div class="score">
            <Select id="evidence-score-{goalId}" label={IepEvidenceFormText.SCORE_LABEL} options={scoreOptions} value={form.score === "" ? undefined : form.score} error={errors.score} onchange={(value) => state.setField(goalId, "score", value)} />
          </div>
          <div class="status">
            <span class="status-label" aria-hidden="true">{IepEvidenceFormText.STATUS_LABEL}</span>
            <RadioGroup
              id="evidence-status-{goalId}"
              legend={IepEvidenceFormText.STATUS_LABEL}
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
          <Textarea id="evidence-response-{goalId}" rows={5} label={IepEvidenceFormText.RESPONSE_LABEL} maxlength={FIELD_LIMIT.response_outcome} value={form.response_outcome} error={errors.response_outcome} oninput={(value) => state.setField(goalId, "response_outcome", value)} />
          <Textarea id="evidence-strengths-{goalId}" rows={5} label={IepEvidenceFormText.STRENGTHS_LABEL} maxlength={FIELD_LIMIT.strengths} value={form.strengths} error={errors.strengths} oninput={(value) => state.setField(goalId, "strengths", value)} />
          <Textarea id="evidence-needs-{goalId}" rows={5} label={IepEvidenceFormText.SUPPORT_NEEDS_LABEL} maxlength={FIELD_LIMIT.support_needs} value={form.support_needs} error={errors.support_needs} oninput={(value) => state.setField(goalId, "support_needs", value)} />
          <Textarea id="evidence-home-{goalId}" rows={5} label={IepEvidenceFormText.HOME_SCHOOL_LABEL} maxlength={FIELD_LIMIT.home_school_connection} value={form.home_school_connection} error={errors.home_school_connection} oninput={(value) => state.setField(goalId, "home_school_connection", value)} />
          <Textarea id="evidence-activity-{goalId}" label={IepEvidenceFormText.ACTIVITY_LABEL} rows={4} maxlength={FIELD_LIMIT.activity} value={form.activity} oninput={(value) => state.setField(goalId, "activity", value)} />
          <Textarea id="evidence-setting-{goalId}" label={IepEvidenceFormText.SETTING_LABEL} rows={3} maxlength={FIELD_LIMIT.setting} value={form.setting} oninput={(value) => state.setField(goalId, "setting", value)} />
          <Textarea id="evidence-frequency-{goalId}" label={IepEvidenceFormText.FREQUENCY_LABEL} rows={3} maxlength={FIELD_LIMIT.frequency} value={form.frequency} oninput={(value) => state.setField(goalId, "frequency", value)} />
        </div>
      {:else if entry}
        <div class="read">
          <dl>
            {#each shown as item (item.label)}
              <div>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            {/each}
          </dl>
          <p class="muted">{IepEvidenceText.AUTHOR} {entry.author}</p>
        </div>
      {:else}
        <p class="muted">{note ?? (form ? IepEvidenceText.NO_ENTRY_YET : IepEvidenceText.NO_ENTRY)}</p>
      {/if}
    </div>
  {/if}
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

  .criteria {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .criteria,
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
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .title h3 {
    flex: none;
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

  .status-label {
    font-size: var(--text-sm);
    font-weight: 500;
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
  }
</style>
