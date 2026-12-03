<script lang="ts">
  import { Braces, Trash2 } from "@lucide/svelte";
  import { ActionsMenu, IconButton, MultiSelect, Switch, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_LEVEL_NAME, NARRATIVE_PART_LABEL, type NarrativePart } from "#lib/constants/class-narrative.ts";
  import { IconButtonSize } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { partMax } from "#lib/utils/class-narrative.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";
  import type { GroupDraft } from "#lib/utils/class-narrative.ts";

  // One group of a subject: its level, who is in it (or that it takes everyone not named), and the words for each part. #N stands for the name of the student.
  let { state, subjectId, group, parts, disabled }: { state: ClassNarrativeState; subjectId: string; group: GroupDraft; parts: readonly NarrativePart[]; disabled: boolean } = $props();

  const id = (suffix: string) => `narrative-${subjectId}-${group.level}-${suffix}`;
  const options = $derived(state.available(subjectId, group.level).map((student) => ({ value: student.id, label: student.full_name })));
  const names = $derived(state.students.filter((student) => group.student_ids.includes(student.id)).map((student) => student.full_name));
  const tokens = CLASS_TOKEN_GROUPS.flatMap((tokenGroup) => tokenGroup.tokens);
  const shown = $derived(names.slice(0, 4).join(", "));
</script>

<section class="group" aria-label={NARRATIVE_LEVEL_NAME[group.level]}>
  <header class="head">
    <h3>{NARRATIVE_LEVEL_NAME[group.level]}</h3>
    {#if !disabled}<IconButton label={ClassNarrativeText.REMOVE_GROUP} icon={Trash2} size={IconButtonSize.COMPACT} onclick={() => state.removeGroup(subjectId, group.level)} />{/if}
  </header>
  <Switch id={id("rest")} label={ClassNarrativeText.EVERYONE_NOT_NAMED} {disabled} checked={group.is_rest} onchange={(on) => state.setRest(subjectId, group.level, on)} />
  {#if group.is_rest}
    <p class="note">{state.restCount(subjectId)} {ClassNarrativeText.FALL_HERE}</p>
  {:else}
    <MultiSelect
      id={id("students")}
      label={ClassNarrativeText.STUDENTS}
      placeholder={ClassNarrativeText.PICK_STUDENTS}
      manyLabel={ClassNarrativeText.STUDENTS}
      {disabled}
      {options}
      values={group.student_ids}
      onchange={(values) => state.setStudents(subjectId, group.level, values)}
    />
    {#if names.length > 0}
      <p class="note">{shown}{names.length > 4 ? ` +${names.length - 4}` : ""}</p>
    {:else if !disabled}
      <p class="note">{ClassNarrativeText.PICK_OR_REST}</p>
    {/if}
  {/if}
  {#each parts as part (part)}
    <div class="part">
      <Textarea id={id(part)} label={NARRATIVE_PART_LABEL[part]} {disabled} rows={part === "closing" ? 2 : 5} maxlength={partMax(part)} value={group.texts[part]} oninput={(value) => state.setText(subjectId, group.level, part, value)} />
      {#if !disabled}
        <div class="word">
          <ActionsMenu id={id(`${part}-words`)} label="{ClassNarrativeText.INSERT_WORD} {NARRATIVE_PART_LABEL[part]}" icon={Braces} items={tokens.map((item) => ({ label: item.label, action: () => state.setText(subjectId, group.level, part, `${group.texts[part]}${item.token}`) }))} />
        </div>
      {/if}
    </div>
  {/each}
</section>

<style lang="scss">
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h3 {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .part {
    position: relative;
  }

  .word {
    position: absolute;
    top: 0;
    right: 0;
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
