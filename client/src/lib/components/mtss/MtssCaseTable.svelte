<script lang="ts">
  import { Badge, EmptyState, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { ClassText, MtssText } from "#lib/constants/copy.ts";
  import { mtssCaseRoute } from "#lib/constants/routes.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import type { MtssCasesState } from "#lib/stores/mtss-cases.svelte.ts";
  import { AREA_LABEL, CASE_COLUMNS, CaseColumn, STATUS_LABEL, STATUS_TONE, TIER_LABEL, openedLabel } from "#lib/utils/mtss.ts";

  let { list }: { list: MtssCasesState } = $props();
</script>

{#if list.slice && list.slice.total === 0}
  <EmptyState title={list.filtered ? MtssText.EMPTY_CASES_FILTERED : MtssText.EMPTY_CASES_TITLE} variant={list.filtered ? EmptyStateVariant.FILTER : EmptyStateVariant.DEFAULT} />
{:else if list.slice && list.data}
  <Table columns={CASE_COLUMNS} rows={list.data.items} rowKey={(item) => item.id} caption={MtssText.CASES_CAPTION}>
    {#snippet cell(item, column)}
      {#if column.key === CaseColumn.STUDENT}
        <a class="link" href={mtssCaseRoute(item.id)}>{item.student.full_name}</a>
      {:else if column.key === CaseColumn.CASE}
        {item.case_number}
      {:else if column.key === CaseColumn.AREAS}
        {#if item.areas.length === 1}
          {AREA_LABEL[item.areas[0]!]}
        {:else}
          <ListPopover
            id="mtss-areas-{item.id}"
            label="{item.areas.length} {MtssText.AREAS_MANY}"
            dialogLabel="{MtssText.AREAS_LIST}: {item.student.full_name}"
            groups={[{ items: item.areas.map((area) => ({ label: AREA_LABEL[area] })) }]}
          />
        {/if}
      {:else if column.key === CaseColumn.STATUS}
        <Badge label={STATUS_LABEL[item.status]} tone={STATUS_TONE[item.status]} />
      {:else if column.key === CaseColumn.TIER}
        {item.tier ? TIER_LABEL[item.tier] : MtssText.NO_TIER}
      {:else if column.key === CaseColumn.LEAD}
        {item.lead.name}
      {:else if column.key === CaseColumn.OPENED}
        {openedLabel(item) || ClassText.EMPTY_VALUE}
      {/if}
    {/snippet}
  </Table>
  <Pagination id="mtss-cases" slice={list.slice} pageSize={list.pageSize} onpage={(page) => list.goTo(page)} onpagesize={(size) => list.setPageSize(size)} />
{/if}

<style lang="scss">
  .link {
    color: var(--color-text);
    font-weight: 500;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
    }
  }
</style>
