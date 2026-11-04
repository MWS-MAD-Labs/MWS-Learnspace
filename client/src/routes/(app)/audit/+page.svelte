<script lang="ts">
  import { onMount } from "svelte";
  import AuditDetailsDialog from "#lib/components/audit/AuditDetailsDialog.svelte";
  import AuditFilters from "#lib/components/audit/AuditFilters.svelte";
  import AuditTable from "#lib/components/audit/AuditTable.svelte";
  import { EmptyState, ErrorState, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AuditText, ClassText } from "#lib/constants/copy.ts";
  import { AuditLogState } from "#lib/stores/audit-log.svelte.ts";

  const audit = new AuditLogState();

  onMount(() => {
    audit.load();
  });
</script>

<section class="page">
  <PageHeader title={AuditText.TITLE} subtitle={AuditText.SUBTITLE} />
  <AuditFilters {audit} />

  {#if audit.status === LoadStatus.OK && audit.data}
    <AuditTable {audit} />
    <AuditDetailsDialog {audit} />
  {:else if audit.status === LoadStatus.INVALID}
    <EmptyState title={audit.message ?? AuditText.PICK_RANGE} />
  {:else if audit.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if audit.status === LoadStatus.UNAVAILABLE || audit.status === LoadStatus.NOT_FOUND}
    <ErrorState onretry={() => audit.reload()} />
  {:else}
    <InlineLoader label={AuditText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
