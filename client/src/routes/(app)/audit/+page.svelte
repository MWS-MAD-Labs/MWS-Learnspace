<script lang="ts">
  import { onMount } from "svelte";
  import AuditDetailsDialog from "#lib/components/audit/AuditDetailsDialog.svelte";
  import AuditFilters from "#lib/components/audit/AuditFilters.svelte";
  import AuditTable from "#lib/components/audit/AuditTable.svelte";
  import { Button, EmptyState, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AuditText, ButtonLabel, ClassText } from "#lib/constants/copy.ts";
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
    <EmptyState title={ClassText.FAILED_TITLE} message={ClassText.FAILED_MESSAGE}>
      {#snippet action()}
        <Button label={ButtonLabel.TRY_AGAIN} onclick={() => audit.reload()} />
      {/snippet}
    </EmptyState>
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
