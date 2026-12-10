<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ClassAttendanceDay from "#lib/components/attendance/ClassAttendanceDay.svelte";
  import ClassAttendanceRecap from "#lib/components/recap/ClassAttendanceRecap.svelte";
  import { SegmentedControl } from "#lib/components/ui/index.ts";
  import { AttendanceQuery } from "#lib/constants/api.ts";
  import { AttendanceText } from "#lib/constants/copy.ts";
  import { classAttendanceViewRoute, classRoute } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { AttendanceView, attendanceViewOf, attendanceViews, canReadAttendanceTab } from "#lib/utils/class-tabs.ts";

  // The Attendance tab: the day, for whoever records or corrects, and the recap of a period with its export. Someone who only reads has the recap alone, without the switch.
  const classId = $derived(page.params.id ?? "");
  const views = $derived(attendanceViews(session.user?.permissions ?? []));
  const view = $derived(attendanceViewOf(views, page.url.searchParams.get(AttendanceQuery.VIEW)));

  // Someone with no part in the attendance of the class has no Attendance tab, so the address goes to Students.
  $effect(() => {
    const user = session.user;
    if (user && !canReadAttendanceTab(user.permissions)) void goto(classRoute(classId), { replaceState: true });
  });
</script>

<div class="attendance">
  {#if views.length > 1}
    <SegmentedControl id="attendance-view" legend={AttendanceText.VIEW_LEGEND} options={views} value={view} onchange={(next) => goto(classAttendanceViewRoute(classId, next), { replaceState: true })} />
  {/if}
  {#if view === AttendanceView.DAY}
    <ClassAttendanceDay />
  {:else}
    <ClassAttendanceRecap />
  {/if}
</div>

<style lang="scss">
  .attendance {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-4);

    > :global(fieldset) {
      align-self: flex-start;
    }
  }
</style>
