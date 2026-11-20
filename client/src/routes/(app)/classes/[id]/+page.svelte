<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import StudentRoster from "#lib/components/classes/StudentRoster.svelte";
  import { EmptyState, IconButton } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, InterventionText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { classInterventionNewRoute } from "#lib/constants/routes.ts";
  import { fetchClassRoster } from "#lib/api/roster-api.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MtssStartState } from "#lib/stores/mtss-start.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { StudentRosterState } from "#lib/stores/student-roster.svelte.ts";
  import { canSeeDuration } from "#lib/utils/roster.ts";

  const classId = $derived(page.params.id ?? "");
  const permissions = $derived(session.user?.permissions ?? []);
  // A new list per class, so moving between classes never shows the old students.
  const roster = $derived(new StudentRosterState(fetchClassRoster(classId)));
  const start = $derived(new MtssStartState(classId));

  // Only a new class loads again: what the list reads while loading (search, filters) must not start another load.
  $effect(() => {
    const current = roster;
    const starting = start;
    untrack(() => {
      void current.load();
      if (canSeeDuration(permissions)) void starting.load();
    });
  });
</script>

{#snippet startAction(student: { id: string })}
  {#if start.canStart(student.id)}
    <IconButton label={InterventionText.START_FOR} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => goto(classInterventionNewRoute(classId, student.id))} />
  {/if}
{/snippet}

{#if roster.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if roster.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else}
  <StudentRoster id="class-students" {roster} today={schoolToday()} showDuration={canSeeDuration(permissions)} rowAction={start.options !== null && start.options.areas.length > 0 ? startAction : undefined} />
{/if}
