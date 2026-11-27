<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, ErrorState, IconLink, InlineLoader, PageHeader, TabRow } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AttendanceQuery } from "#lib/constants/api.ts";
  import { ClassTabLabel, ClassText } from "#lib/constants/copy.ts";
  import { Route, classAttendanceRoute } from "#lib/constants/routes.ts";
  import { ClassHeaderState } from "#lib/stores/class-header.svelte.ts";
  import { provideTabBar } from "#lib/stores/tab-bar-context.ts";
  import { TabBarState } from "#lib/stores/tab-bar.svelte.ts";
  import { defaultAttendanceDate } from "#lib/stores/attendance-day.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { classMeta } from "#lib/utils/academic.ts";
  import { visibleClassTabs } from "#lib/utils/class-tabs.ts";
  import { weekdayName } from "#lib/utils/school-date.ts";

  let { children }: { children: Snippet } = $props();

  const classId = $derived(page.params.id ?? "");
  // What a page puts at the right of the row of tabs (Send to Coordinator for the monthly report) is shown here, as in the IEP of a student.
  const bar = new TabBarState();
  bar.hosted = true;
  provideTabBar(bar);
  // A new state per class, so moving between classes never shows the old header.
  const header = $derived(new ClassHeaderState(classId));
  const tabs = $derived(visibleClassTabs(session.user?.permissions ?? [], classId));
  const attendancePath = $derived(classAttendanceRoute(classId));
  const attendanceWeekday = $derived(
    page.url.pathname === attendancePath
      ? weekdayName(page.url.searchParams.get(AttendanceQuery.DATE) ?? defaultAttendanceDate())
      : null,
  );

  $effect(() => {
    header.load();
  });
</script>

<section class="page">
  {#snippet back()}
    <IconLink href={Route.CLASSES} label={ClassText.BACK} icon={ArrowLeft} />
  {/snippet}

  {#if header.status === LoadStatus.OK && header.klass}
    <PageHeader title={header.klass.name} subtitle={classMeta(header.klass)} action={back} />
    <div class="tab-row">
      <div class="tabs-grow"><TabRow label={ClassTabLabel.NAVIGATION} {tabs} current={page.url.pathname} actions={bar.items} /></div>
      {#if attendanceWeekday}
        <p class="weekday">{attendanceWeekday}</p>
      {/if}
    </div>
    {@render children()}
  {:else if header.status === LoadStatus.NOT_FOUND}
    <PageHeader title={ClassText.NOT_FOUND_TITLE} action={back} />
    <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
  {:else if header.status === LoadStatus.UNAVAILABLE || header.status === LoadStatus.FORBIDDEN}
    <ErrorState title={ClassText.FAILED_TITLE} onretry={() => header.load()} />
  {:else}
    <InlineLoader label={ClassText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .tab-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .tabs-grow {
    flex: 1 1 auto;
    min-width: 0;
  }

  .weekday {
    padding-top: var(--space-1);
    color: var(--color-primary);
    font-family: var(--font-heading);
    font-size: var(--text-md);
    font-weight: 600;
  }

  @include mobile {
    .tab-row {
      align-items: center;
    }
  }
</style>
