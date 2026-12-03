<script lang="ts">
  import { ListChecks } from "@lucide/svelte";
  import { ActionsMenu, MultiSelect } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_LEVEL_NAME, NARRATIVE_LEVELS, NOT_ASSESSED } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { withoutLevel, type ObjectiveRow } from "#lib/utils/class-narrative.ts";

  // The level of each student at one objective, chosen level by level; Not Assessed is for a student the objective does not apply to.
  let { state, subjectId, row, disabled }: { state: ClassNarrativeState; subjectId: string; row: ObjectiveRow; disabled: boolean } = $props();

  const choices = [...NARRATIVE_LEVELS, NOT_ASSESSED] as readonly number[];
  const label = (level: number) => (level === NOT_ASSESSED ? ClassNarrativeText.NOT_ASSESSED : NARRATIVE_LEVEL_NAME[level]!);
  const options = (level: number) => state.students.filter((student) => row.levels[student.id] === undefined || row.levels[student.id] === level).map((student) => ({ value: student.id, label: student.full_name }));
  const values = (level: number) => state.students.filter((student) => row.levels[student.id] === level).map((student) => student.id);
  const missing = $derived(withoutLevel(row, state.students).length);
</script>

{#if row.text.trim() !== "" && state.students.length > 0}
  <div class="levels" role="group" aria-label="{ClassNarrativeText.LEVELS_FOR} {row.text}">
    <div class="grid">
      {#each choices as level (level)}
        <MultiSelect
          id="narrative-objective-{row.id}-level-{level}"
          label={label(level)}
          placeholder={ClassNarrativeText.PICK_STUDENTS}
          manyLabel={ClassNarrativeText.STUDENTS}
          {disabled}
          options={options(level)}
          values={values(level)}
          onchange={(ids) => state.setObjectiveStudents(subjectId, row.id, level, ids)}
        />
      {/each}
    </div>
    {#if !disabled}
      <div class="foot">
        <p class="note" class:alert={missing > 0}>{missing > 0 ? `${missing} ${ClassNarrativeText.NO_LEVEL_YET.toLowerCase()}` : ClassNarrativeText.ALL_PLACED}</p>
        {#if missing > 0}
          <ActionsMenu
            id="narrative-objective-{row.id}-fill"
            label="{ClassNarrativeText.FILL_THE_REST} {row.text}"
            icon={ListChecks}
            items={choices.map((level) => ({ label: `${ClassNarrativeText.FILL_THE_REST_TO} ${label(level)}`, action: () => state.fillObjective(subjectId, row.id, level) }))}
          />
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style lang="scss">
  .levels {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--space-3);
  }

  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .alert {
    color: var(--color-warning-text, var(--color-text));
  }
</style>
