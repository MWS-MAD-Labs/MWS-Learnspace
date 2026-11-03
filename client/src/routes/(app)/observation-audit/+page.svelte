<script lang="ts">
  import { onMount } from "svelte";
  import ObservationAuditFilters from "#lib/components/observations/ObservationAuditFilters.svelte";
  import ObservationAuditTable from "#lib/components/observations/ObservationAuditTable.svelte";
  import { EmptyState, ErrorState, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, ObservationAuditText } from "#lib/constants/copy.ts";
  import { ObservationAuditState } from "#lib/stores/observation-audit.svelte.ts";

  const audit = new ObservationAuditState();

  onMount(() => {
    audit.load();
  });
</script>

<section class="page">
  <PageHeader title={ObservationAuditText.TITLE} subtitle={ObservationAuditText.SUBTITLE} />
  <ObservationAuditFilters {audit} />

  {#if audit.status === LoadStatus.OK && audit.data}
    <ObservationAuditTable {audit} />
  {:else if audit.status === LoadStatus.INVALID}
    <EmptyState title={audit.message ?? ObservationAuditText.PICK_RANGE} />
  {:else if audit.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if audit.status === LoadStatus.UNAVAILABLE || audit.status === LoadStatus.NOT_FOUND}
    <ErrorState title={ObservationAuditText.FAILED_TITLE} onretry={() => audit.load()} />
  {:else}
    <InlineLoader label={ObservationAuditText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
