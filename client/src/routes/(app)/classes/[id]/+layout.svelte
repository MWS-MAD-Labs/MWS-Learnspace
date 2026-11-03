<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { Button, EmptyState, IconLink, InlineLoader, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AttendanceQuery } from "#lib/constants/api.ts";
  import { ButtonLabel, ClassTabLabel, ClassText } from "#lib/constants/copy.ts";
  import { Route, classAttendanceRoute, classRecapRoute, classRoute } from "#lib/constants/routes.ts";
  import { ClassHeaderState } from "#lib/stores/class-header.svelte.ts";
  import { defaultAttendanceDate } from "#lib/stores/attendance-day.svelte.ts";
  import { classMeta } from "#lib/utils/academic.ts";
  import { weekdayName } from "#lib/utils/school-date.ts";

  let { children }: { children: Snippet } = $props();

  const classId = $derived(page.params.id ?? "");
  // A new state per class, so moving between classes never shows the old header.
  const header = $derived(new ClassHeaderState(classId));
  const tabs = $derived([
    { label: ClassTabLabel.STUDENTS, href: classRoute(classId) },
    { label: ClassTabLabel.ATTENDANCE, href: classAttendanceRoute(classId) },
    { label: ClassTabLabel.RECAP, href: classRecapRoute(classId) },
  ]);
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
      <Tabs label={ClassTabLabel.NAVIGATION} {tabs} current={page.url.pathname} />
      {#if attendanceWeekday}
        <p class="weekday">{attendanceWeekday}</p>
      {/if}
    </div>
    {@render children()}
  {:else if header.status === LoadStatus.NOT_FOUND}
    <PageHeader title={ClassText.NOT_FOUND_TITLE} action={back} />
    <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
  {:else if header.status === LoadStatus.UNAVAILABLE || header.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FAILED_TITLE} message={ClassText.FAILED_MESSAGE}>
      {#snippet action()}
        <Button label={ButtonLabel.TRY_AGAIN} onclick={() => header.load()} />
      {/snippet}
    </EmptyState>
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
