<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import StudentRoster from "#lib/components/classes/StudentRoster.svelte";
  import { EmptyState } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { fetchClassRoster } from "#lib/api/roster-api.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { StudentRosterState } from "#lib/stores/student-roster.svelte.ts";
  import { canSeeDuration } from "#lib/utils/roster.ts";

  const classId = $derived(page.params.id ?? "");
  const permissions = $derived(session.user?.permissions ?? []);
  // A new list per class, so moving between classes never shows the old students.
  const roster = $derived(new StudentRosterState(fetchClassRoster(classId)));

  // Only a new class loads again: what the list reads while loading (search, filters) must not start another load.
  $effect(() => {
    const current = roster;
    untrack(() => void current.load());
  });
</script>

{#if roster.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if roster.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else}
  <StudentRoster id="class-students" {roster} today={schoolToday()} showDuration={canSeeDuration(permissions)} />
{/if}
