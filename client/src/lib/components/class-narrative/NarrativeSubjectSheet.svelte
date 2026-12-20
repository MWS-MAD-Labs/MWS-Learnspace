<script lang="ts">
  import type { Snippet } from "svelte";
  import { Braces } from "@lucide/svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeSummaryLevel from "./NarrativeSummaryLevel.svelte";
  import NarrativeUnitActions from "./NarrativeUnitActions.svelte";
  import NarrativeRevisionNotice from "./NarrativeRevisionNotice.svelte";
  import NarrativeTokenText from "./NarrativeTokenText.svelte";
  import NarrativeStudentGallery from "./NarrativeStudentGallery.svelte";
  import { ActionsMenu, Select, TabList, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, isPeriodKind, NARRATIVE_DONE_TEXT, PERIOD_PARTS, SUBJECT_DONE_TEXT } from "#lib/constants/class-narrative.ts";
  import { MidPhotoPart } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { readsOnly, unitStatus } from "#lib/utils/class-narrative-sections.ts";
  import { levelName } from "#lib/utils/class-narrative.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // One subject of a Mid Semester or Semester narrative, one page at a time: its Subject Summary for the whole class (level null), or the words for the
  // students at one level of the scale of the unit.
  let { state: narrativeState, subject, level, period, nav }: { state: ClassNarrativeState; subject: NarrativeSubject; level: number | null; period: string; nav?: Snippet } = $props();

  const key = $derived(subject.subject_id);
  const draft = $derived(narrativeState.draft(key));
  const activeSubject = $derived(narrativeState.subjectView(subject));
  const disabled = $derived(!subject.can_write || activeSubject.done);
  const group = $derived(level === null ? undefined : draft.groups.find((row) => row.level === level));
  const missing = $derived(subject.can_write && !activeSubject.done && subject.version > 0 ? narrativeState.doneProblems(key) : []);
  const reader = $derived(readsOnly(subject));
  const textId = $derived(`narrative-focus-${key}`);
  const tokens = CLASS_TOKEN_GROUPS.flatMap((tokenGroup) => tokenGroup.tokens);
  let selection = $state<{ start: number; end: number } | null>(null);
  const rememberSelection = (event: FocusEvent) => {
    const target = event.currentTarget as HTMLTextAreaElement;
    selection = { start: target.selectionStart, end: target.selectionEnd };
  };
  const insert = (token: string) => {
    const range = selection ?? { start: draft.focus.length, end: draft.focus.length };
    narrativeState.setFocus(key, `${draft.focus.slice(0, range.start)}${token}${draft.focus.slice(range.end)}`);
    const caret = range.start + token.length;
    selection = { start: caret, end: caret };
    requestAnimationFrame(() => {
      const textarea = document.getElementById(textId) as HTMLTextAreaElement | null;
      textarea?.focus();
      textarea?.setSelectionRange(caret, caret);
    });
  };
  const scaleName = $derived(level === null ? "" : (narrativeState.scale[level - 1] ?? ""));
  const levelLabel = $derived(level === null ? "" : levelName(narrativeState.scale, level));
</script>

{#snippet religionTabs()}
  {#if subject.is_religion_subject && (subject.religions ?? []).length > 0}
    <TabList id="religion-view-{subject.subject_id}" label="Religion" tabs={subject.religions!.map((religion) => ({ value: religion.code, label: religion.name, count: religion.student_ids.length }))} value={narrativeState.religionOf(subject.subject_id)?.code ?? subject.religions?.[0]?.code ?? ""} onchange={(value) => narrativeState.selectReligion(subject.subject_id, value)} />
  {/if}
{/snippet}

<NarrativeSheetFrame
  id="narrative-{key}"
  kicker={group ? `${subject.subject_name} · ${scaleName}` : `${subject.subject_name} · ${ClassNarrativeText.SUBJECT_SUMMARY_KICKER}`}
  title={group ? levelLabel : ClassNarrativeText.SUBJECT_SUMMARY}
  month={period}
  status={unitStatus(subject)}
  tabRow={religionTabs}
>
  {#snippet actions()}
    {#if narrativeState.narrative && narrativeState.narrative.grades.length > 1}<Select id="narrative-{key}-grade" label={ClassNarrativeText.GRADE_SCOPE} hideLabel options={narrativeState.gradeOptions} value={narrativeState.gradeScopeId ?? ""} onchange={(value) => void narrativeState.selectGrade(value)} />{/if}
    {@render nav?.()}
    <NarrativeUnitActions state={narrativeState} unitKey={key} unit={activeSubject} doneLabel={ClassNarrativeText.DONE} saveLevel={level} />
  {/snippet}
  {#snippet main()}
    {#if group}
      {#key group.level}<NarrativeSummaryLevel state={narrativeState} {group} {disabled} {reader} done={subject.done} {missing} unitKey={key} parts={PERIOD_PARTS} canResolve={subject.can_write} />{/key}
    {:else}
      <div class="main">
        <NarrativeRevisionNotice {narrativeState} subjectId={key} canResolve={subject.can_write} text={draft.focus} textAreaId={textId} />
        {#if disabled}
          {#if draft.focus.trim() === ""}
            <p class="muted">{ClassNarrativeText.SUBJECT_SUMMARY_NONE}</p>
          {:else}
            <NarrativeTokenText text={draft.focus} />
          {/if}
        {:else}
          <Textarea id={textId} label={ClassNarrativeText.SUBJECT_SUMMARY} hideLabel autoGrow normalizeParagraphPaste rows={4} maxlength={LIMITS.REPORT_FOCUS_MAX} value={draft.focus} onblur={rememberSelection} oninput={(value) => narrativeState.setFocus(key, value)}>
            {#snippet action()}
              <ActionsMenu id="{textId}-words" label="{ClassNarrativeText.INSERT_WORD} {ClassNarrativeText.SUBJECT_SUMMARY}" text={ClassNarrativeText.INSERT_WORD} icon={Braces} items={tokens.map((item) => ({ label: item.label, action: () => insert(item.token) }))} />
            {/snippet}
          </Textarea>
        {/if}
        {#if missing.length > 0}
          <div class="before" role="status">
            <p class="title">{ClassNarrativeText.BEFORE_DONE}</p>
            <ul>{#each missing as problem (problem)}<li>{SUBJECT_DONE_TEXT[problem] ?? NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
          </div>
        {/if}
      </div>
    {/if}
    {#if isPeriodKind(narrativeState.kind) && key}
      <!-- The gallery of this activity for each student, in the card of its subject. -->
      <div class="photos"><NarrativeStudentGallery state={narrativeState} part={MidPhotoPart.ACTIVITY} targetId={key} need={0} /></div>
    {/if}
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .photos {
    width: 100%;
    padding: 0 var(--space-6) var(--space-6);
  }

  .before {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    font-size: var(--text-sm);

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

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
