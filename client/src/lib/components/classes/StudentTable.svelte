<script lang="ts">
  import { EmptyState, ListPopover, Pagination, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { StudentColumn } from "#lib/constants/academic.ts";
  import { ClassText, ListText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { classAttendanceRoute } from "#lib/constants/routes.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import type { TableViewState } from "#lib/stores/table-view.svelte.ts";
  import type { StudentTableRow } from "#lib/utils/academic.ts";

  type Props = {
    id: string;
    view: TableViewState<StudentTableRow>;
    columns: readonly TableColumn[];
    caption: string;
  };

  let { id, view, columns, caption }: Props = $props();
</script>

<div class="student-table">
  <SearchInput
    id="{id}-search"
    label={ClassText.SEARCH_LABEL}
    placeholder={ClassText.SEARCH_PLACEHOLDER}
    maxlength={LIMITS.SEARCH_MAX}
    clearLabel={ClassText.CLEAR_STUDENT_SEARCH}
    value={view.search}
    oninput={(value) => view.setSearch(value)}
  />

  {#if view.slice.total === 0}
    <EmptyState title={ClassText.NO_MATCH} />
  {:else}
    <Table {columns} rows={view.slice.rows} rowKey={(row) => row.id} {caption} sort={view.sort} onsort={(key) => view.toggleSort(key)}>
      {#snippet cell(row, column, index)}
        {#if column.key === StudentColumn.NUMBER}
          <span class="muted">{view.slice.start + index}</span>
        {:else if column.key === StudentColumn.STUDENT}
          <span class="name">{row.full_name}</span>
        {:else if column.key === StudentColumn.NICK_NAME}
          <span class="muted">{row.nick_name}</span>
        {:else if column.key === StudentColumn.NIS}
          <span class="muted">{row.nis ?? ClassText.EMPTY_VALUE}</span>
        {:else if column.key === StudentColumn.GRADE}
          <span class="muted">{row.grade ?? ClassText.EMPTY_VALUE}</span>
        {:else if column.key === StudentColumn.GENDER}
          <span class="muted">{row.gender}</span>
        {:else if column.key === StudentColumn.EMAIL}
          <span class="email">{row.email}</span>
        {:else if column.key === StudentColumn.SE_TEACHER}
          {#if row.support_teachers.length === 1}
            {row.support_teachers[0]}
          {:else if row.support_teachers.length > 1}
            <ListPopover
              id="{id}-teachers-{row.id}"
              label="{row.support_teachers.length} {ListText.TEACHER_MANY}"
              dialogLabel="{ListText.TEACHER_LIST}: {row.full_name}"
              groups={[{ items: row.support_teachers.map((name) => ({ label: name })) }]}
            />
          {:else}
            <span class="muted">{ClassText.NOT_ASSIGNED}</span>
          {/if}
        {:else if column.key === StudentColumn.CLASS}
          {#if row.class_id && row.class_name}
            <a href={classAttendanceRoute(row.class_id)}>{row.class_name}</a>
          {:else}
            <span class="muted">{ClassText.NO_CLASS}</span>
          {/if}
        {/if}
      {/snippet}
      {#snippet footer()}
        <Pagination
          id="{id}-pages"
          slice={view.slice}
          pageSize={view.pageSize}
          onpage={(page) => view.goTo(page)}
          onpagesize={(size) => view.setPageSize(size)}
        />
      {/snippet}
    </Table>
  {/if}
</div>

<style lang="scss">
  .student-table {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .name {
    font-weight: 500;
  }

  .muted {
    color: var(--color-text-muted);
  }

  .email {
    word-break: break-all;
  }

  a {
    color: var(--color-primary);
    font-weight: 500;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
</style>
