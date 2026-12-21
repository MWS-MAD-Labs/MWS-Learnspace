<script lang="ts">
  import type { Snippet } from "svelte";
  import { Braces } from "@lucide/svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeSummaryLevel from "./NarrativeSummaryLevel.svelte";
  import NarrativeUnitActions from "./NarrativeUnitActions.svelte";
  import NarrativeRevisionNotice from "./NarrativeRevisionNotice.svelte";
  import NarrativeTokenText from "./NarrativeTokenText.svelte";
  import { ActionsMenu, Select, TabList, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, HomeroomSummarySection, NARRATIVE_DONE_TEXT, SUMMARY_KEY, SUMMARY_PARTS } from "#lib/constants/class-narrative.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { readsOnly, summaryLevelKey, unitStatus } from "#lib/utils/class-narrative-sections.ts";
  import { levelName } from "#lib/utils/class-narrative.ts";
  import type { NarrativeSummary } from "#lib/validation/class-narrative.ts";

  let { state: narrativeState, summary, level, section, tabs = [], onlevel, nav }: { state: ClassNarrativeState; summary: NarrativeSummary; level: number | null; section?: HomeroomSummarySection; tabs?: { value: string; label: string; count?: number; panelId: string }[]; onlevel?: (key: string) => void; nav?: Snippet } = $props();

  const draft = $derived(narrativeState.draft(SUMMARY_KEY));
  const revisionParts = $derived(summary.revision_parts ?? []);
  const revisionLevels = $derived(summary.revision_levels ?? []);
  const unit = $derived(section ? narrativeState.summaryUnit(section) ?? summary : summary);
  const disabled = $derived(!unit.can_write || unit.done);
  const levels = $derived(section === HomeroomSummarySection.LEVELS);
  const group = $derived(level === null ? undefined : draft.groups.find((row) => row.level === level));
  const levelLabel = $derived(group ? levelName(narrativeState.scale, group.level) : "");
  const missing = $derived(unit.can_write && !unit.done && unit.version > 0 ? narrativeState.doneProblems(SUMMARY_KEY, section) : []);
  const reader = $derived(readsOnly(summary));
  // The words that change for each student, as the parts of a level have them: each report puts in its own student's.
  const tokens = CLASS_TOKEN_GROUPS.flatMap((tokenGroup) => tokenGroup.tokens);
  let selection = $state<{ start: number; end: number } | null>(null);
  const rememberSelection = (event: FocusEvent) => {
    const target = event.currentTarget as HTMLTextAreaElement;
    selection = { start: target.selectionStart, end: target.selectionEnd };
  };
  const insert = (token: string) => {
    const range = selection ?? { start: draft.focus.length, end: draft.focus.length };
    const next = `${draft.focus.slice(0, range.start)}${token}${draft.focus.slice(range.end)}`;
    narrativeState.setFocus(SUMMARY_KEY, next);
    const caret = range.start + token.length;
    selection = { start: caret, end: caret };
    requestAnimationFrame(() => {
      const textarea = document.getElementById("narrative-focus-general") as HTMLTextAreaElement | null;
      textarea?.focus();
      textarea?.setSelectionRange(caret, caret);
    });
  };
  const reading = $derived(unit.done || reader || (!section && level === null && revisionLevels.length > 0 && revisionParts.length < SUMMARY_PARTS.length));
</script>

{#snippet levelTabs()}
  {#if level !== null && onlevel}
    <TabList id="narrative-homeroom-levels" label={ClassNarrativeText.LEVELS} {tabs} value={summaryLevelKey(level)} onchange={onlevel} />
  {/if}
{/snippet}

<NarrativeSheetFrame
  id="narrative-summary"
  kicker={levels || group ? ClassNarrativeText.SUMMARY_TITLE : ClassNarrativeText.SUMMARY_FOCUS_KICKER}
  title={levels ? ClassNarrativeText.LEVELS : group ? levelLabel : ClassNarrativeText.FOCUS}
  month={monthLabel(narrativeState.month)}
  status={unitStatus(unit)}
  tabRow={levels && tabs.length > 1 ? levelTabs : undefined}
>
  {#snippet actions()}
    {#if narrativeState.narrative && narrativeState.narrative.grades.length > 1}<Select id="narrative-summary-grade" label={ClassNarrativeText.GRADE_SCOPE} hideLabel options={narrativeState.gradeOptions} value={narrativeState.gradeScopeId ?? ""} disabled={narrativeState.working || narrativeState.saving !== null} onchange={(value) => void narrativeState.selectGrade(value)} />{/if}
    {@render nav?.()}
    <NarrativeUnitActions state={narrativeState} unitKey={SUMMARY_KEY} {unit} doneLabel={revisionParts.length > 0 ? ClassNarrativeText.MARK_REVISION_DONE : ClassNarrativeText.MARK_SUMMARY_DONE} saveLevel={section ? undefined : level} summarySection={section} />
  {/snippet}
  {#snippet main()}
    {#if group}
      <div id={levels ? "narrative-summary-level-panel" : undefined} role={levels && tabs.length > 1 ? "tabpanel" : undefined} aria-labelledby={levels && tabs.length > 1 ? `narrative-homeroom-levels-${summaryLevelKey(group.level)}` : undefined}>
        {#key group.level}<NarrativeSummaryLevel state={narrativeState} {group} {disabled} {reader} canResolve={summary.can_write} done={unit.done} revisionMode={revisionLevels.length > 0} revisionParts={revisionLevels.find((row) => row.level === group.level)?.parts ?? []} {missing} />{/key}
      </div>
    {:else if levels}
      <div class="main"><p class="muted">{ClassNarrativeText.SUMMARY_NO_GROUPS}</p></div>
    {:else if reading}
      <div class="main">
        {#if level === null}<NarrativeRevisionNotice narrativeState={narrativeState} level={level} canResolve={summary.can_write} text={draft.focus} textAreaId="narrative-focus-general" />{/if}
        {#if draft.focus.trim() === ""}
          <p class="muted">{ClassNarrativeText.FOCUS_NONE}</p>
        {:else}
          <NarrativeTokenText text={draft.focus} />
        {/if}
      </div>
    {:else}
      <div class="main">
        {#if level === null}<NarrativeRevisionNotice narrativeState={narrativeState} level={level} canResolve={summary.can_write} text={draft.focus} textAreaId="narrative-focus-general" />{/if}
        <Textarea id="narrative-focus-general" label={ClassNarrativeText.FOCUS_LABEL} {disabled} autoGrow normalizeParagraphPaste rows={4} maxlength={LIMITS.REPORT_FOCUS_GENERAL_MAX} value={draft.focus} onblur={rememberSelection} oninput={(value) => narrativeState.setFocus(SUMMARY_KEY, value)}>
          {#snippet action()}
            {#if !disabled}<ActionsMenu id="narrative-focus-general-words" label="{ClassNarrativeText.INSERT_WORD} {ClassNarrativeText.FOCUS}" text={ClassNarrativeText.INSERT_WORD} icon={Braces} items={tokens.map((item) => ({ label: item.label, action: () => insert(item.token) }))} />{/if}
          {/snippet}
        </Textarea>
        {#if missing.length > 0}
          <div class="before" role="status">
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
    gap: var(--space-4);
    width: 100%;
    padding: var(--space-5) var(--space-6) var(--space-6);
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
