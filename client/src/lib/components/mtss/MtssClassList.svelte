<script lang="ts">
  import { EmptyState, ErrorState, InlineLoader, ListPopover, Pagination, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MtssText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssClassColumn } from "#lib/constants/mtss.ts";
  import { mtssClassRoute } from "#lib/constants/routes.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import type { MtssClassesState } from "#lib/stores/mtss-classes.svelte.ts";
  import { CLASS_COLUMNS } from "#lib/utils/mtss.ts";

  let { list }: { list: MtssClassesState } = $props();
</script>

<div class="bar">
  <SearchInput
    id="mtss-class-search"
    label={MtssText.SEARCH_CLASSES}
    placeholder={MtssText.SEARCH_CLASSES_PLACEHOLDER}
    value={list.search}
    maxlength={LIMITS.MTSS_SEARCH_MAX}
    clearLabel={MtssText.SEARCH_CLEAR}
    oninput={(value) => list.setSearch(value)}
    onsubmit={() => list.runSearch()}
    onclear={() => list.clearSearch()}
  />
</div>

{#if list.status === LoadStatus.OK && list.data && list.slice}
  {#if list.slice.total === 0}
    <EmptyState
      title={list.filtered ? MtssText.EMPTY_CLASSES_FILTERED : MtssText.EMPTY_CLASSES_TITLE}
      message={list.filtered ? undefined : MtssText.EMPTY_CLASSES_MESSAGE}
      variant={list.filtered ? EmptyStateVariant.FILTER : EmptyStateVariant.DEFAULT}
    />
  {:else}
    <Table columns={CLASS_COLUMNS} rows={list.data.items} rowKey={(item) => item.id} caption={MtssText.CLASSES_CAPTION}>
      {#snippet cell(item, column)}
        {#if column.key === MtssClassColumn.NAME}
          <a class="link" href={mtssClassRoute(item.id)}>{item.name}</a>
        {:else if column.key === MtssClassColumn.GRADE}
          {item.grade.name}
        {:else if column.key === MtssClassColumn.STUDENTS}
          {item.student_count}
        {:else if column.key === MtssClassColumn.HOMEROOM}
          {#if item.homeroom.length === 1}
            {item.homeroom[0]!.name}
          {:else if item.homeroom.length > 1}
            <ListPopover
              id="mtss-homeroom-{item.id}"
              label="{item.homeroom.length} {MtssText.HOMEROOM_MANY}"
              dialogLabel="{MtssText.HOMEROOM_LIST}: {item.name}"
              groups={[{ items: item.homeroom.map((teacher) => ({ label: teacher.name })) }]}
            />
          {/if}
        {/if}
      {/snippet}
    </Table>
    <Pagination id="mtss-classes" slice={list.slice} pageSize={list.pageSize} onpage={(page) => list.goTo(page)} onpagesize={(size) => list.setPageSize(size)} />
  {/if}
{:else if list.status === LoadStatus.UNAVAILABLE || list.status === LoadStatus.FORBIDDEN || list.status === LoadStatus.NOT_FOUND}
  <ErrorState title={MtssText.FAILED_TITLE} onretry={() => list.load()} />
{:else}
  <InlineLoader label={MtssText.LOADING} />
{/if}

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }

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
