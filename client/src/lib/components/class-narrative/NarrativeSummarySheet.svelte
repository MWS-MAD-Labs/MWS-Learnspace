<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeSummaryLevel from "./NarrativeSummaryLevel.svelte";
  import NarrativeUnitActions from "./NarrativeUnitActions.svelte";
  import { ActionsMenu, Button, ListPopover, Table, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT, NARRATIVE_LEVEL_HINT, SUMMARY_KEY, SUMMARY_PARTS } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { freeLevels } from "#lib/utils/class-narrative.ts";
  import { mentionedSubjects, readsOnly, summaryLevelKey, summaryLevelRows } from "#lib/utils/class-narrative-sections.ts";
  import type { NarrativeSummary } from "#lib/validation/class-narrative.ts";

  // The homeroom summary, one page at a time: the learning focus of the month for the whole class (level null), or the words for the students at one
  // level. `onopen` goes to another page of it, after a level is added or removed.
  let { state, summary, level, nav, aside, review, onopen }: { state: ClassNarrativeState; summary: NarrativeSummary; level: number | null; nav?: Snippet; aside?: Snippet; review?: Snippet; onopen: (key: string) => void } = $props();

  const draft = $derived(state.draft(SUMMARY_KEY));
  const disabled = $derived(!summary.can_write || summary.done);
  const group = $derived(level === null ? undefined : draft.groups.find((row) => row.level === level));
  const free = $derived(freeLevels(draft));
  const missing = $derived(summary.can_write && !summary.done && summary.version > 0 ? state.doneProblems(SUMMARY_KEY) : []);
  const subjects = $derived(mentionedSubjects(draft.focus, (state.narrative?.subjects ?? []).map((subject) => subject.subject_name)));
  const left = $derived(state.leftOut(SUMMARY_KEY));
  const reader = $derived(readsOnly(summary));
  const levelRows = $derived(summaryLevelRows(draft, state.students, SUMMARY_PARTS));
  type LevelRow = (typeof levelRows)[number];
  const columns: TableColumn[] = [
    { key: "level", label: ClassNarrativeText.LEVEL },
    { key: "count", label: ClassNarrativeText.STUDENTS, align: TableAlignment.RIGHT },
    { key: "written", label: ClassNarrativeText.PARTS_WRITTEN, align: TableAlignment.RIGHT },
  ];
  const add = (value: number) => {
    state.addGroup(SUMMARY_KEY, value);
    onopen(summaryLevelKey(value));
  };
  const remove = (value: number) => {
    state.removeGroup(SUMMARY_KEY, value);
    onopen(SUMMARY_KEY);
  };
</script>

<NarrativeSheetFrame
  id="narrative-summary"
  kicker={group ? ClassNarrativeText.SUMMARY_LEVEL_KICKER : ClassNarrativeText.SUMMARY_FOCUS_KICKER}
  title={group ? `${ClassNarrativeText.LEVEL} ${group.level}` : ClassNarrativeText.FOCUS}
  month={monthLabel(state.month)}
>
  {#snippet tools()}
    {#if group}<span class="hint">{NARRATIVE_LEVEL_HINT[group.level]}</span>{/if}
    {#if !disabled && free.length > 0}
      <ActionsMenu id="narrative-summary-add" label="{ClassNarrativeText.ADD_LEVEL} {ClassNarrativeText.LEVEL}" icon={Plus} items={free.map((value) => ({ label: `${ClassNarrativeText.ADD_LEVEL} ${ClassNarrativeText.LEVEL} ${value}`, action: () => add(value) }))} />
    {/if}
    {#if group}{@render aside?.()}{/if}
  {/snippet}
  {#snippet actions()}
    {@render nav?.()}
    <NarrativeUnitActions {state} unitKey={SUMMARY_KEY} unit={summary} doneLabel={ClassNarrativeText.MARK_SUMMARY_DONE} />
  {/snippet}
  {#snippet main()}
    <div class="main">
      {#if group}
        {#key group.level}<NarrativeSummaryLevel {state} {group} {disabled} />{/key}
      {:else if reader}
        <section class="read" aria-labelledby="narrative-focus-read">
          <h3 id="narrative-focus-read">{ClassNarrativeText.FOCUS}</h3>
          <p class="document" class:muted={draft.focus.trim() === ""}>{draft.focus.trim() === "" ? ClassNarrativeText.FOCUS_NONE : draft.focus}</p>
        </section>
        {#if levelRows.length > 0}
          <section class="read" aria-labelledby="narrative-levels-read">
            <h3 id="narrative-levels-read">{ClassNarrativeText.WORDS_EACH}</h3>
            <Table {columns} rows={levelRows} rowKey={(row: LevelRow) => String(row.level)} caption={ClassNarrativeText.WORDS_EACH} stackOnMobile={false}>
              {#snippet cell(row: LevelRow, column)}
                {#if column.key === "level"}
                  <button type="button" class="link" onclick={() => onopen(summaryLevelKey(row.level))}>{ClassNarrativeText.LEVEL} {row.level}</button>
                {:else if column.key === "count"}
                  <span class="figure">{row.count}</span>
                {:else}
                  <span class="figure" class:done={row.written === row.total}>{row.written}/{row.total}</span>
                {/if}
              {/snippet}
            </Table>
          </section>
        {/if}
      {:else}
        <Textarea id="narrative-focus-general" label={ClassNarrativeText.FOCUS_MONTH_HINT} {disabled} rows={18} maxlength={LIMITS.REPORT_FOCUS_GENERAL_MAX} value={draft.focus} oninput={(value) => state.setFocus(SUMMARY_KEY, value)} />
      {/if}
    </div>
  {/snippet}
  {#snippet panel()}
    {#if reader && review}
      {@render review()}
    {:else}
    <div class="panel">
      {#if group}
        {#if left.length > 0}
          <div class="block">
            <p class="title">{ClassNarrativeText.NOT_IN_LEVEL}</p>
            <p class="muted"><ListPopover id="narrative-summary-left" label={String(left.length)} dialogLabel={ClassNarrativeText.NOT_IN_LEVEL} groups={[{ items: left.map((student) => ({ label: student.full_name })) }]} /></p>
            {#if !disabled && !group.is_rest}
              <Button label={ClassNarrativeText.ADD_TO_LEVEL} variant={ButtonVariant.OUTLINE} onclick={() => state.setStudents(SUMMARY_KEY, group.level, [...group.student_ids, ...left.map((student) => student.id)])} />
            {/if}
          </div>
        {/if}
        {#if !disabled}<Button label={ClassNarrativeText.REMOVE_GROUP} icon={Trash2} variant={ButtonVariant.GHOST} onclick={() => remove(group.level)} />{/if}
      {:else}
        <div class="block">
          <p class="title">{ClassNarrativeText.SUBJECTS_THIS_MONTH}</p>
          <ol class="subjects">
            {#each subjects as subject, index (subject.name)}
              <li><span class="number">{index + 1}</span><span class="name">{subject.name}</span><span class:done={subject.mentioned} class="state">{subject.mentioned ? ClassNarrativeText.MENTIONED : ClassNarrativeText.NOT_MENTIONED}</span></li>
            {/each}
          </ol>
          <p class="note">{ClassNarrativeText.MENTIONED_NOTE}</p>
        </div>
        {#if draft.groups.length === 0 && !disabled}<p class="muted">{ClassNarrativeText.SUMMARY_NO_GROUPS}</p>{/if}
      {/if}
      {#if missing.length > 0}
        <div class="block before" role="status">
          <p class="title">{ClassNarrativeText.BEFORE_DONE}</p>
          <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
        </div>
      {/if}
    </div>
    {/if}
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    padding: var(--space-5) var(--space-6);
  }

  .read {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-width: 48rem;

    h3 {
      margin: 0;
      font-size: var(--text-md);
      font-weight: 600;
    }
  }

  .document {
    line-height: 1.7;
    white-space: pre-line;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-weight: 600;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .figure {
    font-variant-numeric: tabular-nums;

    &.done {
      color: var(--color-success);
    }
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-5) var(--space-6);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  .before {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);

    ul {
      margin: 0;
      padding-left: var(--space-4);
      color: var(--color-warning);
    }
  }

  p {
    margin: 0;
  }

  .title {
    font-weight: 600;
  }

  .hint,
  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .note {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .subjects {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      gap: var(--space-2);
    }
  }

  .number {
    width: 1.25rem;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .name {
    flex: 1;
  }

  .state {
    color: var(--color-text-muted);
    font-size: var(--text-xs);

    &.done {
      color: var(--color-success);
    }
  }
</style>
