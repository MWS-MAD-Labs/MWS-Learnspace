<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import MtssStudentList from "#lib/components/mtss/MtssStudentList.svelte";
  import MtssTeacherTable from "#lib/components/mtss/MtssTeacherTable.svelte";
  import { EmptyState, ErrorState, IconLink, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MtssText } from "#lib/constants/copy.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MtssClassState } from "#lib/stores/mtss-class.svelte.ts";
  import { MtssRosterState } from "#lib/stores/mtss-roster.svelte.ts";

  const classId = $derived(page.params.id ?? "");
  const detail = new MtssClassState();
  const roster = new MtssRosterState(() => classId);

  onMount(async () => {
    await detail.load(classId);
    if (detail.status === LoadStatus.OK) void roster.load();
  });
</script>

<section class="page">
  {#snippet back()}
    <IconLink href={Route.MTSS} label={MtssText.BACK} icon={ArrowLeft} />
  {/snippet}

  {#if detail.status === LoadStatus.OK && detail.data}
    <PageHeader title={detail.data.name} action={back} />
    <MtssTeacherTable detail={detail.data} />
    <MtssStudentList {roster} today={schoolToday()} />
  {:else if detail.status === LoadStatus.NOT_FOUND}
    <PageHeader title={MtssText.NOT_FOUND_TITLE} action={back} />
    <EmptyState title={MtssText.NOT_FOUND_TITLE} message={MtssText.NOT_FOUND_MESSAGE} />
  {:else if detail.status === LoadStatus.FORBIDDEN}
    <PageHeader title={MtssText.FORBIDDEN_TITLE} action={back} />
    <EmptyState title={MtssText.FORBIDDEN_TITLE} message={MtssText.FORBIDDEN_MESSAGE} />
  {:else if detail.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={MtssText.FAILED_TITLE} onretry={() => detail.load(classId)} />
  {:else}
    <InlineLoader label={MtssText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
