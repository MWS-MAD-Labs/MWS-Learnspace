<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ActionsMenu, EmptyState, ErrorState, IconLink, InlineLoader, PageHeader, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ObservationText, StudentHistoryText } from "#lib/constants/copy.ts";
  import { observationRoute, Route } from "#lib/constants/routes.ts";
  import { StudentHistoryState } from "#lib/stores/student-history.svelte.ts";
  import { HISTORY_COLUMNS, HistoryColumn, historyCell } from "#lib/utils/student-history.ts";
  import { goto } from "$app/navigation";

  const history = new StudentHistoryState(page.params.id ?? "");

  onMount(() => {
    history.load();
  });
</script>

<section class="page">
  <PageHeader title={StudentHistoryText.TITLE}>
    {#snippet eyebrow()}
      <IconLink href={Route.OBSERVATIONS} label={ObservationText.BACK} icon={ArrowLeft} />
    {/snippet}
  </PageHeader>

  {#if history.status === LoadStatus.OK}
    {#if history.items.length === 0}
      <EmptyState title={StudentHistoryText.EMPTY} />
    {:else}
      <Table columns={HISTORY_COLUMNS} rows={history.items} rowKey={(item) => item.assignment_id} caption={StudentHistoryText.CAPTION}>
        {#snippet cell(item, column)}
          {#if column.key === HistoryColumn.ACTIONS}
            <ActionsMenu
              id="history-actions-{item.assignment_id}"
              label="{ObservationText.ROW_ACTIONS}: {item.definition.title}"
              items={[{ label: StudentHistoryText.DETAILS, action: () => goto(observationRoute(item.assignment_id)) }]}
            />
          {:else}
            {historyCell(item, column.key)}
          {/if}
        {/snippet}
      </Table>
    {/if}
  {:else if history.status === LoadStatus.FORBIDDEN || history.status === LoadStatus.NOT_FOUND}
    <EmptyState title={ObservationText.FORBIDDEN_TITLE} message={ObservationText.FORBIDDEN_MESSAGE} />
  {:else if history.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={StudentHistoryText.FAILED_TITLE} onretry={() => history.load()} />
  {:else}
    <InlineLoader label={StudentHistoryText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
