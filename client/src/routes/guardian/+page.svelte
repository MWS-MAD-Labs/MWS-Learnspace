<script lang="ts">
  import { onMount } from "svelte";
  import GuardianReportList from "#lib/components/guardian/GuardianReportList.svelte";
  import { EmptyState, ErrorState, InlineLoader, PageHeader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianReportsState } from "#lib/stores/guardian-reports.svelte.ts";
  import { guardianSession } from "#lib/stores/guardian-session.svelte.ts";
  import { childOptions } from "#lib/utils/guardian.ts";

  const state = new GuardianReportsState();
  const options = $derived(childOptions(guardianSession.me?.children ?? []));

  onMount(() => {
    void state.load();
  });
</script>

<section class="page">
  <PageHeader title={GuardianText.REPORTS_TITLE} />
  {#if options.length > 0}
    <div class="filter">
      <Select id="guardian-child" label={GuardianText.CHILD} {options} value={state.studentId} onchange={(value) => state.setChild(value)} />
    </div>
  {/if}
  {#if state.status === LoadStatus.OK}
    {#if state.items.length === 0}
      <EmptyState title={GuardianText.NO_REPORTS_TITLE} message={GuardianText.NO_REPORTS_MESSAGE} />
    {:else}
      <GuardianReportList items={state.items} />
    {/if}
  {:else if state.status === LoadStatus.LOADING}
    <InlineLoader label={GuardianText.CHECKING} />
  {:else}
    <ErrorState title={GuardianText.LOAD_FAILED_TITLE} message={GuardianText.LOAD_FAILED_MESSAGE} onretry={() => state.load()} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .filter {
    max-width: 18rem;
  }
</style>
