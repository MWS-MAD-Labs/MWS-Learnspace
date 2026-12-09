<script lang="ts">
  import { Braces } from "@lucide/svelte";
  import { ActionsMenu, Button, MultiSelect, Select, Switch, TabList, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassNarrativeText, NARRATIVE_PART_LABEL, SUMMARY_KEY, SUMMARY_PARTS, type NarrativePart } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { partMax, type GroupDraft } from "#lib/utils/class-narrative.ts";
  import { nextPart, previewText } from "#lib/utils/class-narrative-sections.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";

  // One level of the homeroom summary: who is in it, then one part at a time in tabs, with how it reads for one of its students.
  let { state: store, group, disabled }: { state: ClassNarrativeState; group: GroupDraft; disabled: boolean } = $props();

  const id = (suffix: string) => `narrative-summary-${group.level}-${suffix}`;
  let part = $state<NarrativePart>(SUMMARY_PARTS[0]!);
  let reader = $state<string | null>(null);
  const options = $derived(store.available(SUMMARY_KEY, group.level).map((student) => ({ value: student.id, label: student.full_name })));
  const members = $derived(group.is_rest ? store.students.filter((student) => !store.draft(SUMMARY_KEY).groups.some((row) => !row.is_rest && row.student_ids.includes(student.id))) : store.students.filter((student) => group.student_ids.includes(student.id)));
  const shown = $derived(members.find((student) => student.id === reader) ?? members[0]);
  const tabs = $derived(SUMMARY_PARTS.map((value) => ({ value, label: NARRATIVE_PART_LABEL[value], dot: !disabled && group.texts[value].trim() === "" })));
  const tokens = CLASS_TOKEN_GROUPS.flatMap((tokenGroup) => tokenGroup.tokens);
  const insert = (token: string) => store.setText(SUMMARY_KEY, group.level, part, `${group.texts[part]}${token}`);
</script>

<div class="level">
  <div class="who">
    <Switch id={id("rest")} label={ClassNarrativeText.EVERYONE_NOT_NAMED} {disabled} checked={group.is_rest} onchange={(on) => store.setRest(SUMMARY_KEY, group.level, on)} />
    {#if group.is_rest}
      <p class="note">{store.restCount(SUMMARY_KEY)} {ClassNarrativeText.FALL_HERE}</p>
    {:else}
      <MultiSelect id={id("students")} label="{ClassNarrativeText.STUDENTS} ({members.length})" placeholder={ClassNarrativeText.PICK_STUDENTS} manyLabel={ClassNarrativeText.STUDENTS} {disabled} {options} values={group.student_ids} onchange={(values) => store.setStudents(SUMMARY_KEY, group.level, values)} />
      {#if members.length > 0}<p class="note">{members.map((student) => student.full_name).join(", ")}</p>{:else if !disabled}<p class="note">{ClassNarrativeText.PICK_OR_REST}</p>{/if}
    {/if}
  </div>

  <TabList id={id("parts")} label={ClassNarrativeText.PARTS} {tabs} value={part} onchange={(value) => (part = value)} />
  {#key part}
    <div role="tabpanel" aria-labelledby="{id('parts')}-{part}">
      <Textarea id={id(part)} label={NARRATIVE_PART_LABEL[part]} {disabled} rows={8} maxlength={partMax(part)} value={group.texts[part]} oninput={(value) => store.setText(SUMMARY_KEY, group.level, part, value)}>
        {#snippet action()}
          {#if !disabled}<ActionsMenu id={id(`${part}-words`)} label="{ClassNarrativeText.INSERT_WORD} {NARRATIVE_PART_LABEL[part]}" icon={Braces} items={tokens.map((item) => ({ label: item.label, action: () => insert(item.token) }))} />{/if}
        {/snippet}
      </Textarea>
    </div>
  {/key}
  {#if nextPart(SUMMARY_PARTS, part)}
    {@const following = nextPart(SUMMARY_PARTS, part)!}
    <div class="next"><Button label="{ClassNarrativeText.NEXT}: {NARRATIVE_PART_LABEL[following]}" variant={ButtonVariant.GHOST} onclick={() => (part = following)} /></div>
  {/if}

  {#if shown}
    <div class="preview">
      <div class="preview-head">
        <span class="preview-title">{ClassNarrativeText.PREVIEW_FOR}</span>
        <div class="reader"><Select id={id("reader")} label={ClassNarrativeText.PREVIEW_FOR} hideLabel options={members.map((student) => ({ value: student.id, label: student.full_name }))} value={shown.id} onchange={(value) => (reader = value)} /></div>
      </div>
      <p class:empty={group.texts[part].trim() === ""}>{group.texts[part].trim() === "" ? ClassNarrativeText.PREVIEW_NOTHING : previewText(group.texts[part], shown.full_name.split(" ")[0]!)}</p>
    </div>
  {/if}
</div>

<style lang="scss">
  .level {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
  }

  .who {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .next {
    display: flex;
    justify-content: flex-end;
    margin-top: calc(var(--space-3) * -1);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .preview {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-page);

    p {
      margin: 0;
      line-height: 1.6;
      white-space: pre-line;

      &.empty {
        color: var(--color-text-muted);
      }
    }
  }

  .preview-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .preview-title {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .reader {
    min-width: 12rem;
  }
</style>
