<script lang="ts">
  import { Braces } from "@lucide/svelte";
  import { ActionsMenu, ListPopover, MultiSelect, Select, SegmentedControl, TabList, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT, NARRATIVE_PART_LABEL, SUMMARY_KEY, SUMMARY_PARTS, type NarrativeDoneProblem, type NarrativePart } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { partMax, type GroupDraft } from "#lib/utils/class-narrative.ts";
  import NarrativeTokenText from "./NarrativeTokenText.svelte";
  import NarrativeRevisionNotice from "./NarrativeRevisionNotice.svelte";
  import { previewText, tokenPieces } from "#lib/utils/class-narrative-sections.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";

  // One level of the homeroom summary: who is in it, then one part at a time. Once the writer is done, the result reads as one student's report in the
  // main space rather than as disabled fields. A reviewer still sees the source text with its changing words marked.
  // `unitKey` and `parts`: the homeroom summary by default, or a Mid Semester or Semester subject with its five parts.
  type Props = { state: ClassNarrativeState; group: GroupDraft; disabled: boolean; reader: boolean; done?: boolean; revisionMode?: boolean; revisionParts?: readonly NarrativePart[]; missing: readonly NarrativeDoneProblem[]; unitKey?: string; parts?: readonly NarrativePart[]; canResolve?: boolean };
  let { state: store, group: initial, disabled, reader, done = false, revisionMode = false, revisionParts = [], missing, unitKey = SUMMARY_KEY, parts = SUMMARY_PARTS, canResolve = false }: Props = $props();

  const level = $derived(initial.level);
  const group = $derived(store.draft(unitKey).groups.find((row) => row.level === level) ?? initial);
  const id = (suffix: string) => `narrative-${unitKey === SUMMARY_KEY ? "summary" : unitKey}-${level}-${suffix}`;
  // svelte-ignore state_referenced_locally
  let part = $state<NarrativePart>(parts[0]!);
  let previewFor = $state<string | null>(null);
  const options = $derived(store.summaryStudentOptions(group.level, unitKey));
  const students = $derived(unitKey === SUMMARY_KEY ? store.students : store.studentsFor(unitKey));
  const members = $derived(group.is_rest ? students.filter((student) => !store.draft(unitKey).groups.some((row) => !row.is_rest && row.student_ids.includes(student.id))) : students.filter((student) => group.student_ids.includes(student.id)));
  const shown = $derived(members.find((student) => student.id === previewFor) ?? members[0]);
  const left = $derived(store.leftOut(unitKey));
  const partDisabled = $derived(disabled || (revisionMode && !revisionParts.includes(part)));
  const tabs = $derived(parts.map((value) => ({ value, label: NARRATIVE_PART_LABEL[value], dot: !partDisabled && group.texts[value].trim() === "" })));
  const tokens = CLASS_TOKEN_GROUPS.flatMap((tokenGroup) => tokenGroup.tokens);
  let selection = $state<{ start: number; end: number } | null>(null);
  const rememberSelection = (event: FocusEvent) => {
    const target = event.currentTarget as HTMLTextAreaElement;
    selection = { start: target.selectionStart, end: target.selectionEnd };
  };
  const insert = (token: string) => {
    const current = group.texts[part];
    const range = selection ?? { start: current.length, end: current.length };
    const next = `${current.slice(0, range.start)}${token}${current.slice(range.end)}`;
    store.setText(unitKey, group.level, part, next);
    const caret = range.start + token.length;
    selection = { start: caret, end: caret };
    requestAnimationFrame(() => {
      const textarea = document.getElementById(id(part)) as HTMLTextAreaElement | null;
      textarea?.focus();
      textarea?.setSelectionRange(caret, caret);
    });
  };
  const text = $derived(group.texts[part]);
  const marked = $derived(tokenPieces(text).some((piece) => piece.token));
  const preview = $derived(shown ? previewText(text, shown.full_name, shown.full_name.split(" ")[0]!) : "");
  const scope = $derived(group.is_rest ? "everyone" : "selected");
  const scopes = [
    { value: "everyone", label: ClassNarrativeText.EVERYONE },
    { value: "selected", label: ClassNarrativeText.SELECTED_STUDENTS },
  ];
  const setScope = (value: string) => void store.setSummaryScope(group.level, value === "everyone", unitKey);
  const scopeProblem = $derived(store.summaryLevelProblem(group.level, unitKey));
  const everyoneCount = $derived(group.is_rest ? store.restCount(unitKey) : 0);
  const used = $derived(group.is_rest || group.student_ids.length > 0);
</script>

<div class="level">
  <div class="main">
    {#if reader || !done}
      <div class="who">
      {#if reader}
        <span class="muted">{group.is_rest ? ClassNarrativeText.EVERYONE : ClassNarrativeText.SELECTED_STUDENTS}</span>
      {:else if !done}
        <SegmentedControl id={id("scope")} legend={ClassNarrativeText.STUDENT_SCOPE} options={scopes} value={scope} onchange={setScope} />
        {#if !group.is_rest}
          <div class="choose">
            <MultiSelect id={id("students")} label={ClassNarrativeText.STUDENTS} hideLabel placeholder={ClassNarrativeText.PICK_STUDENTS} manyLabel={ClassNarrativeText.STUDENTS} {disabled} {options} values={group.student_ids} onchange={(values) => void store.setSummaryStudents(group.level, values, unitKey)} />
          </div>
        {/if}
        {#if group.is_rest && everyoneCount > 0}<p class="scope-note">{everyoneCount} {everyoneCount === 1 ? ClassNarrativeText.STUDENT.toLowerCase() : ClassNarrativeText.STUDENTS.toLowerCase()} {everyoneCount === 1 ? ClassNarrativeText.CURRENTLY_IN_LEVEL : ClassNarrativeText.CURRENTLY_IN_LEVEL_MANY}</p>{/if}
        {#if scopeProblem}<p class="scope-warning" role="alert">{scopeProblem}</p>{/if}
      {/if}
      </div>
    {/if}

    {#if used || reader}
      <TabList id={id("parts")} label={ClassNarrativeText.PARTS} {tabs} value={part} onchange={(value) => (part = value)} />
      {#key part}
      <div role="tabpanel" class="panel-body" aria-labelledby="{id('parts')}-{part}">
        <NarrativeRevisionNotice narrativeState={store} subjectId={unitKey === SUMMARY_KEY ? null : unitKey} level={level} part={part} {canResolve} text={text} textAreaId={id(part)} />
        {#if reader}
          {#if text.trim() === ""}
            <p class="muted">{ClassNarrativeText.PREVIEW_NOTHING}</p>
          {:else}
            <NarrativeTokenText {text} />
            {#if marked}<p class="note">{ClassNarrativeText.TOKEN_NOTE}</p>{/if}
          {/if}
        {:else if done}
          <div class="reading">
            {#if shown}
              <div class="read-as">
                <Select id={id("preview")} label={ClassNarrativeText.PREVIEW_FOR} hideLabel options={members.map((student) => ({ value: student.id, label: student.full_name }))} value={shown.id} onchange={(value) => (previewFor = value)} />
              </div>
              {#if text.trim() === ""}
                <p class="muted">{ClassNarrativeText.PREVIEW_NOTHING}</p>
              {:else}
                <div class="preview-text">{#each preview.split(/\n\s*\n/) as paragraph, index (index)}<p>{paragraph}</p>{/each}</div>
              {/if}
              <p class="note">{ClassNarrativeText.PREVIEW_CAPTION}</p>
            {:else}
              <p class="muted">{ClassNarrativeText.PICK_OR_REST}</p>
            {/if}
          </div>
        {:else}
          <Textarea id={id(part)} label={NARRATIVE_PART_LABEL[part]} disabled={partDisabled} autoGrow normalizeParagraphPaste rows={4} maxlength={partMax(part)} value={text} onblur={rememberSelection} oninput={(value) => store.setText(unitKey, group.level, part, value)}>
            {#snippet action()}
              {#if !partDisabled}<ActionsMenu id={id(`${part}-words`)} label="{ClassNarrativeText.INSERT_WORD} {NARRATIVE_PART_LABEL[part]}" text={ClassNarrativeText.INSERT_WORD} icon={Braces} items={tokens.map((item) => ({ label: item.label, action: () => insert(item.token) }))} />{/if}
            {/snippet}
          </Textarea>
        {/if}
      </div>
      {/key}
    {:else}
      <div class="not-used">
        <p class="not-used-title">{ClassNarrativeText.NOT_USED}</p>
        <p>{ClassNarrativeText.ASSIGN_STUDENTS}</p>
      </div>
    {/if}
    {#if !reader && !done && (left.length > 0 || missing.length > 0)}
      <div class="notes">
        {#if left.length > 0}
          <div class="block">
            <p class="title">{ClassNarrativeText.NOT_IN_LEVEL}</p>
            <p><ListPopover id={id("left")} label={String(left.length)} dialogLabel={ClassNarrativeText.NOT_IN_LEVEL} groups={[{ items: left.map((student) => ({ label: student.full_name })) }]} /></p>
          </div>
        {/if}
        {#if missing.length > 0}
          <div class="block before" role="status">
            <p class="title">{ClassNarrativeText.BEFORE_DONE}</p>
            <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style lang="scss">
  .level {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
    width: 100%;
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .main :global([role="tablist"]) {
    flex-wrap: wrap;
    row-gap: 0;
    overflow-x: auto;
    overflow-y: hidden;
    max-width: 100%;
  }

  .who {
    font-size: var(--text-sm);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3) var(--space-5);
  }

  .choose {
    min-width: 14rem;
  }

  .scope-note,
  .scope-warning {
    flex: 1 1 100%;
    margin: 0;
    font-size: var(--text-xs);
  }

  .scope-note {
    color: var(--color-text-muted);
  }

  .scope-warning {
    color: var(--color-warning);
  }

  .panel-body {
    min-width: 0;
    width: 100%;
  }

  .not-used {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-5) 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);

    p {
      margin: 0;
    }
  }

  .not-used-title {
    color: var(--color-text);
    font-weight: 600;
  }

  .reading {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    padding-top: var(--space-2);
  }

  .read-as {
    display: flex;
    align-items: center;
    gap: var(--space-3);

    :global(.select) {
      min-width: 13rem;
    }
  }

  .preview-text {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    font-size: var(--text-sm);
    line-height: 1.75;

    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
  }

  .notes {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);

    p {
      margin: 0;
    }
  }

  .before ul {
    margin: 0;
    padding-left: var(--space-4);
    color: var(--color-warning);
  }

  .title {
    font-weight: 600;
  }

  .muted,
  .note {
    margin: 0;
    color: var(--color-text-muted);
  }

  .note {
    font-size: var(--text-xs);
  }
</style>
