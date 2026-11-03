<script lang="ts">
  import { onMount } from "svelte";
  import ClassTable from "#lib/components/classes/ClassTable.svelte";
  import StudentTable from "#lib/components/classes/StudentTable.svelte";
  import { Button, EmptyState, InlineLoader } from "#lib/components/ui/index.ts";
  import { ALL_CLASS_COLUMNS, LoadStatus, MY_CLASS_COLUMNS, SUPPORTED_STUDENT_COLUMNS } from "#lib/constants/academic.ts";
  import { ButtonLabel, ClassText } from "#lib/constants/copy.ts";
  import { ClassesPageState } from "#lib/stores/classes-page.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canSeeAllClasses } from "#lib/utils/academic.ts";

  const classes = new ClassesPageState(canSeeAllClasses(session.user?.permissions ?? []));

  onMount(() => {
    classes.load();
  });
</script>

{#if classes.status === LoadStatus.OK}
  {#if classes.isEmpty}
    <EmptyState title={ClassText.NOTHING_TO_SHOW} />
  {/if}

  {#if classes.hasMine}
    <section class="group" aria-labelledby="my-classes">
      <h2 id="my-classes">{ClassText.MY_CLASSES}</h2>
      <ClassTable id="my-classes" caption={ClassText.MY_CLASSES} columns={MY_CLASS_COLUMNS} view={classes.mineView} />
    </section>
  {/if}

  {#if classes.hasSupported}
    <section class="group" aria-labelledby="my-students">
      <div class="heading">
        <h2 id="my-students">{ClassText.MY_STUDENTS}</h2>
        <p>{ClassText.MY_STUDENTS_HINT}</p>
      </div>
      <StudentTable id="my-students-table" view={classes.supportedView} columns={SUPPORTED_STUDENT_COLUMNS} caption={ClassText.MY_STUDENTS} />
    </section>
  {/if}

  {#if classes.showAll}
    <section class="group" aria-label={ClassText.ALL_CLASSES}>
      {#if classes.hasMine || classes.hasSupported}
        <h2>{ClassText.ALL_CLASSES}</h2>
      {/if}
      {#if classes.all.length === 0}
        <EmptyState title={ClassText.NO_CLASSES} />
      {:else}
        <ClassTable
          id="all-classes"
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
    </section>
  {/if}
{:else if classes.status === LoadStatus.UNAVAILABLE || classes.status === LoadStatus.FORBIDDEN || classes.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.FAILED_TITLE} message={ClassText.FAILED_MESSAGE}>
    {#snippet action()}
      <Button label={ButtonLabel.TRY_AGAIN} onclick={() => classes.load()} />
    {/snippet}
  </EmptyState>
{:else}
  <InlineLoader label={ClassText.LOADING} />
{/if}

<style lang="scss">
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  .heading p {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
