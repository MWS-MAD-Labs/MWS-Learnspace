<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import TeacherTable from "#lib/components/classes/TeacherTable.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, RosterText } from "#lib/constants/copy.ts";
  import { ClassTeachersState } from "#lib/stores/class-teachers.svelte.ts";

  const teachers = $derived(new ClassTeachersState(page.params.id ?? ""));

  $effect(() => {
    const current = teachers;
    untrack(() => void current.load());
  });
</script>

{#if teachers.status === LoadStatus.OK}
  <TeacherTable teachers={teachers.teachers} />
{:else if teachers.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if teachers.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if teachers.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={RosterText.TEACHERS_FAILED} onretry={() => teachers.load()} />
{:else}
  <InlineLoader label={RosterText.TEACHERS_LOADING} />
{/if}
