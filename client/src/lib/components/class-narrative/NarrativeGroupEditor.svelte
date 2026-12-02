<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { Checkbox, IconButton, Select, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_LEVEL_NAME, NARRATIVE_LEVELS, NARRATIVE_PART_LABEL, type NarrativePart } from "#lib/constants/class-narrative.ts";
  import { IconButtonSize } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { partMax } from "#lib/utils/class-narrative.ts";
  import type { GroupDraft } from "#lib/utils/class-narrative.ts";

  // One group of a subject: the level, who is in it (or that it holds the rest), and the words for each part. #N stands for the name of the student.
  let { state, subjectId, group, parts, disabled, usedLevels }: { state: ClassNarrativeState; subjectId: string; group: GroupDraft; parts: readonly NarrativePart[]; disabled: boolean; usedLevels: number[] } = $props();

  const id = (suffix: string) => `narrative-${subjectId}-${group.level}-${suffix}`;
  const levelOptions = $derived(NARRATIVE_LEVELS.filter((level) => level === group.level || !usedLevels.includes(level)).map((level) => ({ value: String(level), label: NARRATIVE_LEVEL_NAME[level]! })));
</script>

<section class="group" aria-label={NARRATIVE_LEVEL_NAME[group.level]}>
  <header class="head">
    <Select id={id("level")} label={ClassNarrativeText.LEVEL} hideLabel {disabled} options={levelOptions} value={String(group.level)} onchange={(value) => state.setLevel(subjectId, group.level, Number(value))} />
    {#if !disabled}<IconButton label={ClassNarrativeText.REMOVE_GROUP} icon={Trash2} size={IconButtonSize.COMPACT} onclick={() => state.removeGroup(subjectId, group.level)} />{/if}
  </header>
  <Checkbox id={id("rest")} label={ClassNarrativeText.THE_REST} {disabled} checked={group.is_rest} onchange={(on) => state.setRest(subjectId, group.level, on)} />
  {#if !group.is_rest}
    <fieldset class="students">
      <legend>{ClassNarrativeText.STUDENTS}</legend>
      {#each state.students as student (student.id)}
        <Checkbox id={id(`student-${student.id}`)} label={student.full_name} {disabled} checked={group.student_ids.includes(student.id)} onchange={(on) => state.toggleStudent(subjectId, group.level, student.id, on)} />
      {/each}
    </fieldset>
  {/if}
  {#each parts as part (part)}
    <Textarea id={id(part)} label={NARRATIVE_PART_LABEL[part]} {disabled} rows={part === "closing" ? 2 : 5} maxlength={partMax(part)} value={group.texts[part]} oninput={(value) => state.setText(subjectId, group.level, part, value)} />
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

  .students {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: var(--space-2);
    margin: 0;
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);

    legend {
      padding: 0 var(--space-2);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
  }
</style>
