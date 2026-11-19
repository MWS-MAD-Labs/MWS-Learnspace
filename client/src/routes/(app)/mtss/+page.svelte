<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import AllClasses from "#lib/components/classes/AllClasses.svelte";
  import StudentRoster from "#lib/components/classes/StudentRoster.svelte";
  import { ErrorState, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, MtssText } from "#lib/constants/copy.ts";
  import { MtssView } from "#lib/constants/mtss.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassesPageState } from "#lib/stores/classes-page.svelte.ts";
  import { MtssTeacherState } from "#lib/stores/mtss-teacher.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canSeeDuration, mtssView } from "#lib/utils/mtss.ts";

  const view = $derived(mtssView(session.user?.permissions ?? []));

  // A manager goes in by the same list of classes as the classes page; a teacher goes straight to their students.
  const classes = new ClassesPageState(true);
  const teacher = new MtssTeacherState();

  // Someone with no part in MTSS has no business here: this address goes home.
  $effect(() => {
    if (session.user && view === null) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (view === MtssView.CLASSES) void classes.load();
    else if (view === MtssView.STUDENTS) void teacher.load();
  });
</script>

{#if view !== null}
  <section class="page">
    <PageHeader title={MtssText.TITLE} />
    {#if view === MtssView.CLASSES}
      {#if classes.status === LoadStatus.OK}
        <AllClasses id="mtss-classes" {classes} />
      {:else if classes.status === LoadStatus.UNAVAILABLE || classes.status === LoadStatus.FORBIDDEN || classes.status === LoadStatus.NOT_FOUND}
        <ErrorState title={ClassText.FAILED_TITLE} onretry={() => classes.load()} />
      {:else}
        <InlineLoader label={ClassText.LOADING} />
      {/if}
    {:else if teacher.status === LoadStatus.OK}
      <StudentRoster id="mtss-students" roster={teacher.roster} today={schoolToday()} showDuration={canSeeDuration(session.user?.permissions ?? [])} classes={teacher.classes} />
    {:else if teacher.status === LoadStatus.LOADING}
      <InlineLoader label={MtssText.LOADING} />
    {:else}
      <ErrorState title={MtssText.FAILED_TITLE} onretry={() => teacher.load()} />
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
