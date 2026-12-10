<script lang="ts">
  import { onMount } from "svelte";
  import AllClasses from "#lib/components/classes/AllClasses.svelte";
  import ClassTable from "#lib/components/classes/ClassTable.svelte";
  import StudentTable from "#lib/components/classes/StudentTable.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus, MY_CLASS_COLUMNS, SUPPORTED_STUDENT_COLUMNS } from "#lib/constants/academic.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { ClassesPageState } from "#lib/stores/classes-page.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canSeeAllClasses } from "#lib/utils/academic.ts";
  import { showsAttendanceDashboard } from "#lib/utils/dashboard.ts";

  const classes = new ClassesPageState(canSeeAllClasses(session.user?.permissions ?? []), session.user ? showsAttendanceDashboard(session.user) : false);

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
      <AllClasses id="all-classes" {classes} />
    </section>
  {/if}
{:else if classes.status === LoadStatus.UNAVAILABLE || classes.status === LoadStatus.FORBIDDEN || classes.status === LoadStatus.NOT_FOUND}
  <ErrorState title={ClassText.FAILED_TITLE} onretry={() => classes.load()} />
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
