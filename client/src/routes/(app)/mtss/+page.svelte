<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import MtssClassList from "#lib/components/mtss/MtssClassList.svelte";
  import MtssStudentList from "#lib/components/mtss/MtssStudentList.svelte";
  import MtssTeacherTable from "#lib/components/mtss/MtssTeacherTable.svelte";
  import { PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MtssText } from "#lib/constants/copy.ts";
  import { ALL, MtssView } from "#lib/constants/mtss.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { PageSize } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MtssClassState } from "#lib/stores/mtss-class.svelte.ts";
  import { MtssClassesState } from "#lib/stores/mtss-classes.svelte.ts";
  import { MtssRosterState } from "#lib/stores/mtss-roster.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { mtssView } from "#lib/utils/mtss.ts";

  const view = $derived(mtssView(session.user?.permissions ?? []));

  const classes = new MtssClassesState();
  const teacherClasses = $derived(classes.data?.items ?? []);
  // A teacher in one class works in that class; in several, in the one picked or all of them.
  const single = $derived(teacherClasses.length === 1 ? teacherClasses[0]!.id : null);
  const roster = new MtssRosterState(() => single);
  const card = new MtssClassState();
  const shown = $derived(single ?? (roster.classFilter === ALL ? null : roster.classFilter));

  // Someone with no part in MTSS has no business here: this address goes home.
  $effect(() => {
    if (session.user && view === null) void goto(Route.HOME, { replaceState: true });
  });

  $effect(() => {
    if (view === MtssView.STUDENTS && shown) void card.load(shown);
  });

  onMount(async () => {
    if (view === MtssView.CLASSES) {
      void classes.load();
    } else if (view === MtssView.STUDENTS) {
      // The classes first, so a teacher with one class is not asked for twice. All of them are read for the filter.
      classes.pageSize = PageSize.EXTRA_LARGE;
      await classes.load();
      void roster.load();
    }
  });
</script>

{#if view !== null}
  <section class="page">
    <PageHeader title={MtssText.TITLE} />
    {#if view === MtssView.CLASSES}
      <MtssClassList list={classes} />
    {:else}
      {#if shown && card.status === LoadStatus.OK && card.data}
        <MtssTeacherTable detail={card.data} />
      {/if}
      <MtssStudentList {roster} today={schoolToday()} classes={teacherClasses} />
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
