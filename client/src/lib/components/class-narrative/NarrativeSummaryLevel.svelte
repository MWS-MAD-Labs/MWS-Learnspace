<script lang="ts">
  import { Braces, Trash2 } from "@lucide/svelte";
  import { ActionsMenu, Button, ListPopover, MultiSelect, Select, Switch, TabList, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT, NARRATIVE_PART_LABEL, SUMMARY_KEY, SUMMARY_PARTS, type NarrativeDoneProblem, type NarrativePart } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { partMax, type GroupDraft } from "#lib/utils/class-narrative.ts";
  import { paragraphsOf, previewText, tokenPieces } from "#lib/utils/class-narrative-sections.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";

  // One level of the homeroom summary: who is in it, then one part at a time in tabs. The writer writes it with a preview for one student beside;
  // who only reads it sees the text as it stands, the words that change for each student marked.
  type Props = { state: ClassNarrativeState; group: GroupDraft; disabled: boolean; reader: boolean; missing: readonly NarrativeDoneProblem[]; onremove: () => void };
  let { state: store, group, disabled, reader, missing, onremove }: Props = $props();

  const id = (suffix: string) => `narrative-summary-${group.level}-${suffix}`;
  let part = $state<NarrativePart>(SUMMARY_PARTS[0]!);
  let previewFor = $state<string | null>(null);
  const options = $derived(store.available(SUMMARY_KEY, group.level).map((student) => ({ value: student.id, label: student.full_name })));
  const members = $derived(group.is_rest ? store.students.filter((student) => !store.draft(SUMMARY_KEY).groups.some((row) => !row.is_rest && row.student_ids.includes(student.id))) : store.students.filter((student) => group.student_ids.includes(student.id)));
  const shown = $derived(members.find((student) => student.id === previewFor) ?? members[0]);
  const left = $derived(store.leftOut(SUMMARY_KEY));
  const tabs = $derived(SUMMARY_PARTS.map((value) => ({ value, label: NARRATIVE_PART_LABEL[value], dot: !disabled && group.texts[value].trim() === "" })));
  const tokens = CLASS_TOKEN_GROUPS.flatMap((tokenGroup) => tokenGroup.tokens);
  const insert = (token: string) => store.setText(SUMMARY_KEY, group.level, part, `${group.texts[part]}${token}`);
  const text = $derived(group.texts[part]);
  const marked = $derived(tokenPieces(text).some((piece) => piece.token));
</script>

<div class="level" class:reader>
  <div class="main">
    <div class="who">
      <span class="members">
        <span class="muted">{ClassNarrativeText.STUDENTS}</span>
        {#if members.length > 0}
          <ListPopover id={id("members")} label="{members.length} {ClassNarrativeText.STUDENTS.toLowerCase()}" dialogLabel="{ClassNarrativeText.LEVEL} {group.level}" groups={[{ items: members.map((student) => ({ label: student.full_name })) }]} />
        {:else}
          <span>0</span>
        {/if}
      </span>
      {#if reader}
        <span class="muted">{ClassNarrativeText.EVERYONE_NOT_NAMED_LONG}: {group.is_rest ? ClassNarrativeText.YES : ClassNarrativeText.NO}</span>
      {:else}
        <Switch id={id("rest")} label={ClassNarrativeText.EVERYONE_NOT_NAMED_LONG} {disabled} checked={group.is_rest} onchange={(on) => store.setRest(SUMMARY_KEY, group.level, on)} />
        {#if !group.is_rest}
          <div class="choose">
            <MultiSelect id={id("students")} label={ClassNarrativeText.STUDENTS} hideLabel placeholder={ClassNarrativeText.PICK_STUDENTS} manyLabel={ClassNarrativeText.STUDENTS} {disabled} {options} values={group.student_ids} onchange={(values) => store.setStudents(SUMMARY_KEY, group.level, values)} />
          </div>
        {/if}
      {/if}
    </div>

    <TabList id={id("parts")} label={ClassNarrativeText.PARTS} {tabs} value={part} onchange={(value) => (part = value)} />
    {#key part}
      <div role="tabpanel" class="panel-body" aria-labelledby="{id('parts')}-{part}">
        {#if reader}
          {#if text.trim() === ""}
            <p class="muted">{ClassNarrativeText.PREVIEW_NOTHING}</p>
          {:else}
            <div class="document">
              {#each paragraphsOf(text) as paragraph, index (index)}
                <p>{#each tokenPieces(paragraph) as piece, at (at)}{#if piece.token}<span class="token" title={piece.token}>{piece.text}</span>{:else}{piece.text}{/if}{/each}</p>
              {/each}
            </div>
            {#if marked}<p class="note">{ClassNarrativeText.TOKEN_NOTE}</p>{/if}
          {/if}
        {:else}
          <Textarea id={id(part)} label={NARRATIVE_PART_LABEL[part]} {disabled} rows={10} maxlength={partMax(part)} value={text} oninput={(value) => store.setText(SUMMARY_KEY, group.level, part, value)}>
            {#snippet action()}
              {#if !disabled}<ActionsMenu id={id(`${part}-words`)} label="{ClassNarrativeText.INSERT_WORD} {NARRATIVE_PART_LABEL[part]}" text={ClassNarrativeText.INSERT_WORD} icon={Braces} items={tokens.map((item) => ({ label: item.label, action: () => insert(item.token) }))} />{/if}
            {/snippet}
          </Textarea>
        {/if}
      </div>
    {/key}
  </div>

  {#if !reader}
    <aside class="aside" aria-label={ClassNarrativeText.PREVIEW}>
      <h3>{ClassNarrativeText.PREVIEW}</h3>
      {#if shown}
        <Select id={id("preview")} label={ClassNarrativeText.PREVIEW_FOR} hideLabel options={members.map((student) => ({ value: student.id, label: student.full_name }))} value={shown.id} onchange={(value) => (previewFor = value)} />
        <p class="preview" class:empty={text.trim() === ""}>{text.trim() === "" ? ClassNarrativeText.PREVIEW_NOTHING : previewText(text, shown.full_name, shown.full_name.split(" ")[0]!)}</p>
        <p class="note">{ClassNarrativeText.PREVIEW_CAPTION} {NARRATIVE_PART_LABEL[part]}.</p>
      {:else}
        <p class="muted">{ClassNarrativeText.PICK_OR_REST}</p>
      {/if}
      {#if left.length > 0}
        <div class="block">
          <p class="title">{ClassNarrativeText.NOT_IN_LEVEL}</p>
          <p><ListPopover id={id("left")} label={String(left.length)} dialogLabel={ClassNarrativeText.NOT_IN_LEVEL} groups={[{ items: left.map((student) => ({ label: student.full_name })) }]} /></p>
          {#if !disabled && !group.is_rest}
            <Button label={ClassNarrativeText.ADD_TO_LEVEL} variant={ButtonVariant.OUTLINE} onclick={() => store.setStudents(SUMMARY_KEY, group.level, [...group.student_ids, ...left.map((student) => student.id)])} />
          {/if}
        </div>
      {/if}
      {#if missing.length > 0}
        <div class="block before" role="status">
          <p class="title">{ClassNarrativeText.BEFORE_DONE}</p>
          <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
        </div>
      {/if}
      {#if !disabled}<div class="remove"><Button label={ClassNarrativeText.REMOVE_GROUP} icon={Trash2} variant={ButtonVariant.GHOST} onclick={onremove} /></div>{/if}
    </aside>
  {/if}
</div>

<style lang="scss">
  .level {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 18.75rem;

    &.reader {
      grid-template-columns: minmax(0, 1fr);
    }

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .main :global([role="tablist"]) {
    flex-wrap: wrap;
    row-gap: 0;
    overflow: visible;
  }

  .who {
    font-size: var(--text-sm);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3) var(--space-5);
  }

  .members {
    display: inline-flex;
    gap: var(--space-2);
  }

  .choose {
    min-width: 14rem;
  }

  .panel-body {
    min-width: 0;
  }

  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    max-width: 42.5rem;
    font-size: var(--text-sm);
    line-height: 1.7;

    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
  }

  .token {
    display: inline-block;
    padding: 0 var(--space-1);
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-accent);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    line-height: 1.4;
  }

  .aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
    padding: var(--space-5);
    border-left: 1px solid var(--color-border-subtle);
    font-size: var(--text-sm);

    @include below-desktop {
      border-top: 1px solid var(--color-border-subtle);
      border-left: 0;
    }

    h3 {
      margin: 0;
      font-family: var(--font-body);
      font-size: var(--text-sm);
      font-weight: 600;
    }
  }

  .preview {
    margin: 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-accent);
    line-height: 1.6;
    white-space: pre-line;
    overflow-wrap: anywhere;

    &.empty {
      color: var(--color-text-muted);
    }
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

  .remove {
    display: flex;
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
