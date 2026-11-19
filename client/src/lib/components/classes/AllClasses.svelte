<script lang="ts">
  import ClassTable from "./ClassTable.svelte";
  import { EmptyState } from "#lib/components/ui/index.ts";
  import { ALL_CLASS_COLUMNS } from "#lib/constants/academic.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import type { ClassesPageState } from "#lib/stores/classes-page.svelte.ts";

  // The list of every class a person sees, with its filters: on the classes page and as the way into MTSS for a manager.
  let { id, classes }: { id: string; classes: ClassesPageState } = $props();
</script>

{#if classes.all.length === 0}
  <EmptyState title={ClassText.NO_CLASSES} />
{:else}
  <ClassTable
    {id}
    caption={ClassText.ALL_CLASSES}
    columns={ALL_CLASS_COLUMNS}
    view={classes.allView}
    academicYears={classes.academicYears}
    academicYearId={classes.academicYearId}
    grades={classes.gradeOptions}
    grade={classes.grade}
    units={classes.unitOptions}
    unit={classes.unit}
    onAcademicYear={(value) => classes.setAcademicYear(value)}
    onGrade={(value) => classes.setGrade(value)}
    onUnit={(value) => classes.setUnit(value)}
    onReset={() => classes.resetClassFilters()}
  />
{/if}
