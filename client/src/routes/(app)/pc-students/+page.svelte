<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Card, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { PcMentorText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { PcStudentsState } from "#lib/stores/pc-mentor.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  // The students of the PC rooms a person mentors, to open the Passion part of their reports.
  const allowed = $derived(session.user?.permissions.includes(Permission.PC_MENTOR) ?? false);
  const state = new PcStudentsState();

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) void state.load();
  });
</script>

<svelte:head><title>{PcMentorText.TITLE}</title></svelte:head>

{#if allowed}
  <section class="page">
    <h1>{PcMentorText.TITLE}</h1>
    <p class="muted">{PcMentorText.INTRO}</p>
    {#if state.status === LoadStatus.LOADING}
      <InlineLoader label={PcMentorText.LOADING} />
    {:else if state.status !== LoadStatus.OK}
      <ErrorState title={PcMentorText.FAILED} onretry={() => state.load()} />
    {:else if state.rooms.length === 0}
      <EmptyState title={PcMentorText.EMPTY_TITLE} message={PcMentorText.EMPTY_MESSAGE} />
    {:else}
      {#each state.rooms as room (room.id)}
        <Card>
          <section class="room" aria-label={room.name}>
            <h2>{room.name}</h2>
            <p class="muted">{room.students.length} {PcMentorText.STUDENT_COUNT}</p>
            <ul>
              {#each room.students as student (student.id)}
                <li><a href="{Route.PC_STUDENTS}/{student.id}">{student.full_name}</a><span class="muted">{student.class.name}</span></li>
              {/each}
            </ul>
          </section>
        </Card>
      {/each}
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h1,
  h2,
  p {
    margin: 0;
  }

  .muted {
    color: var(--color-text-muted);
  }

  .room {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
