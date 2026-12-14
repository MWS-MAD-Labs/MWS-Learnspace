<script lang="ts">
  import type { Snippet } from "svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeSummaryLevel from "./NarrativeSummaryLevel.svelte";
  import NarrativeUnitActions from "./NarrativeUnitActions.svelte";
  import NarrativeRevisionNotice from "./NarrativeRevisionNotice.svelte";
  import { ListPopover, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT, NarrativeStatus, SUMMARY_KEY, SUMMARY_PARTS } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { narrativeWaiting } from "#lib/utils/class-narrative.ts";
  import { mentionedSubjects, paragraphsOf, readsOnly, unitStatus } from "#lib/utils/class-narrative-sections.ts";
  import type { NarrativeSummary } from "#lib/validation/class-narrative.ts";

  // The homeroom summary, one page at a time: the learning focus of the month for the whole class (level null), or the words for the students at one
  // level. All three levels are permanent pages of the summary.
  // `workflow` is off where the review panel of the page sits beside the sheet and already says what happens next.
  let { state, summary, level, nav, workflow = true }: { state: ClassNarrativeState; summary: NarrativeSummary; level: number | null; nav?: Snippet; workflow?: boolean } = $props();

  const draft = $derived(state.draft(SUMMARY_KEY));
  const revisionParts = $derived(summary.revision_parts ?? []);
  const revisionLevels = $derived(summary.revision_levels ?? []);
  const disabled = $derived(!summary.can_write || (summary.done && revisionParts.length === 0));
  const group = $derived(level === null ? undefined : draft.groups.find((row) => row.level === level));
  const missing = $derived(summary.can_write && !summary.done && summary.version > 0 ? state.doneProblems(SUMMARY_KEY) : []);
  const subjects = $derived(mentionedSubjects(draft.focus, (state.narrative?.subjects ?? []).map((subject) => subject.subject_name)));
  const reader = $derived(readsOnly(summary));
  const reading = $derived((summary.done && revisionParts.length === 0) || reader || (level === null && revisionLevels.length > 0 && revisionParts.length < SUMMARY_PARTS.length));
  const writableStatus = $derived(state.narrative?.status === null || state.narrative?.status === NarrativeStatus.DRAFT || state.narrative?.status === NarrativeStatus.REVISION_REQUESTED);
  const waiting = $derived(narrativeWaiting(state.progress.pending ?? []));
</script>

{#snippet workflowBlock()}
  <div class="workflow">
    <p class="title">{ClassNarrativeText.NEXT_TITLE}</p>
    <p class="progress">{state.progress.done} of {state.progress.total} {ClassNarrativeText.REQUIRED_PROGRESS}</p>
    {#if waiting}
      <div class="waiting">
        {#if waiting.direct}
          <span>{waiting.direct}</span>
        {:else}
          <span>{ClassNarrativeText.WAITING_FOR_SECTION}</span>
          <ListPopover id="narrative-summary-waiting" label="{waiting.count} {ClassNarrativeText.SECTIONS_WAITING}" dialogLabel={ClassNarrativeText.WAITING_SECTIONS} groups={[{ items: waiting.items }]} />
        {/if}
      </div>
    {/if}
    {#if writableStatus}<p class="note">{ClassNarrativeText.AUTO_SEND}</p>{/if}
  </div>
{/snippet}

{#snippet focusPanel()}
  <aside class="panel" aria-label={ClassNarrativeText.SUBJECTS_NAMED}>
    {#if !reading}
      <div class="block">
        <p class="title">{ClassNarrativeText.SUBJECTS_NAMED}</p>
        <p class="note">{ClassNarrativeText.SUBJECTS_NAMED_NOTE}</p>
        <ul class="subjects">
          {#each subjects as subject (subject.name)}
            <li><span class="dot" class:done={subject.mentioned} aria-hidden="true"></span><span class="name">{subject.name}</span><span class:done={subject.mentioned} class="state">{subject.mentioned ? ClassNarrativeText.MENTIONED : ClassNarrativeText.NOT_MENTIONED}</span></li>
          {/each}
        </ul>
        <p class="note">{ClassNarrativeText.SUBJECTS_NAMED_FOOT}</p>
      </div>
      {#if draft.groups.length === 0 && !disabled}<p class="muted">{ClassNarrativeText.SUMMARY_NO_GROUPS}</p>{/if}
      {#if missing.length > 0}
        <div class="block before" role="status">
          <p class="title">{ClassNarrativeText.BEFORE_DONE}</p>
          <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
        </div>
      {/if}
    {/if}
    {#if workflow}{@render workflowBlock()}{/if}
  </aside>
{/snippet}

<NarrativeSheetFrame
  id="narrative-summary"
  kicker={group ? ClassNarrativeText.SUMMARY_TITLE : ClassNarrativeText.SUMMARY_FOCUS_KICKER}
  title={group ? `${ClassNarrativeText.LEVEL} ${group.level}` : ClassNarrativeText.FOCUS}
  month={monthLabel(state.month)}
  status={unitStatus(summary)}
  panel={!group && (!reading || workflow) ? focusPanel : undefined}
>
  {#snippet actions()}
    {@render nav?.()}
    <NarrativeUnitActions {state} unitKey={SUMMARY_KEY} unit={summary} doneLabel={revisionParts.length > 0 ? ClassNarrativeText.MARK_REVISION_DONE : ClassNarrativeText.MARK_SUMMARY_DONE} saveLevel={level} />
  {/snippet}
  {#snippet main()}
    {#if group}
      {#key group.level}<NarrativeSummaryLevel {state} {group} {disabled} {reader} done={summary.done && revisionParts.length === 0} revisionMode={revisionLevels.length > 0} revisionParts={revisionLevels.find((row) => row.level === group.level)?.parts ?? []} {missing} />{/key}
    {:else if reading}
      <div class="main">
        {#if level === null}<NarrativeRevisionNotice narrativeState={state} level={level} canResolve={summary.can_write} text={draft.focus} textAreaId="narrative-focus-general" />{/if}
        {#if draft.focus.trim() === ""}
          <p class="muted">{ClassNarrativeText.FOCUS_NONE}</p>
        {:else}
          <div class="document">{#each paragraphsOf(draft.focus) as paragraph, index (index)}<p>{paragraph}</p>{/each}</div>
        {/if}
      </div>
    {:else}
      <div class="main">
        {#if level === null}<NarrativeRevisionNotice narrativeState={state} level={level} canResolve={summary.can_write} text={draft.focus} textAreaId="narrative-focus-general" />{/if}
        <Textarea id="narrative-focus-general" label={ClassNarrativeText.FOCUS_LABEL} {disabled} autoGrow normalizeParagraphPaste rows={4} maxlength={LIMITS.REPORT_FOCUS_GENERAL_MAX} value={draft.focus} oninput={(value) => state.setFocus(SUMMARY_KEY, value)} />
      </div>
    {/if}
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: min(100%, 48rem);
    box-sizing: border-box;
    padding-right: var(--space-6);
    border-right: 1px solid var(--color-border-subtle);
    font-size: var(--text-sm);
    line-height: 1.7;

    p {
      margin: 0;
      overflow-wrap: anywhere;
    }

    @include below-desktop {
      width: 100%;
      padding-right: 0;
      border-right: 0;
    }
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    min-height: 100%;
    box-sizing: border-box;
    padding: var(--space-5);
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

  .workflow {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-top: var(--space-2);
  }

  .progress,
  .waiting {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .waiting {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
  }

  p {
    margin: 0;
  }

  .title {
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .note {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    line-height: 1.5;
  }

  .subjects {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: var(--space-1) 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
  }

  .dot {
    flex: none;
    width: 0.5rem;
    height: 0.5rem;
    box-sizing: border-box;
    border: 1.5px solid var(--color-text-placeholder);
    border-radius: 50%;

    &.done {
      border: 0;
      background: var(--color-success);
    }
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
