<script lang="ts">
  import { EmptyState, Pagination, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { TEACHER_ROLE_LABEL } from "#lib/constants/academic.ts";
  import { ClassText, RosterText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { TeacherColumn } from "#lib/constants/roster.ts";
  import { PageSize } from "#lib/constants/ui.ts";
  import { TableViewState } from "#lib/stores/table-view.svelte.ts";
  import { TEACHER_COLUMNS, TEACHER_INITIAL_SORT, teacherSearchTexts, teacherSortValue } from "#lib/utils/roster.ts";
  import type { ClassTeacher } from "#lib/validation/roster.ts";

  let { teachers }: { teachers: readonly ClassTeacher[] } = $props();

  const view = new TableViewState({ rows: () => teachers, searchTexts: teacherSearchTexts, sortValue: teacherSortValue, initialSort: TEACHER_INITIAL_SORT });
  // Search and paging only matter when the teachers do not fit one page.
  const paged = $derived(teachers.length > Number(PageSize.SMALL));
</script>

{#snippet pages()}
  <Pagination id="class-teachers-pages" slice={view.slice} pageSize={view.pageSize} onpage={(page) => view.goTo(page)} onpagesize={(size) => view.setPageSize(size)} />
{/snippet}

<section class="teachers" aria-labelledby="class-teachers-title">
  <h2 id="class-teachers-title">{RosterText.TEACHERS_TITLE} ({teachers.length})</h2>
  {#if teachers.length === 0}
    <EmptyState title={RosterText.TEACHERS_NONE} />
  {:else}
    {#if paged}
      <SearchInput
        id="class-teachers-search"
        label={RosterText.SEARCH_TEACHERS}
        placeholder={RosterText.SEARCH_TEACHERS_PLACEHOLDER}
        maxlength={LIMITS.SEARCH_MAX}
        clearLabel={RosterText.SEARCH_CLEAR}
        value={view.search}
        oninput={(value) => view.setSearch(value)}
      />
    {/if}
    {#if view.slice.total === 0}
      <EmptyState title={RosterText.TEACHERS_NO_MATCH} />
    {:else}
      <Table footer={paged ? pages : undefined} columns={TEACHER_COLUMNS} rows={view.slice.rows} rowKey={(row) => row.person_id + row.role + (row.subject ?? "")} caption={RosterText.TEACHERS_CAPTION} sort={view.sort} onsort={(key) => view.toggleSort(key)}>
        {#snippet cell(row, column)}
          {#if column.key === TeacherColumn.NAME}
            <span class="name">{row.name}</span>
          {:else if column.key === TeacherColumn.ROLE}
            {TEACHER_ROLE_LABEL[row.role]}
          {:else if column.key === TeacherColumn.SUBJECT}
            <span class="muted">{row.subject ?? ClassText.EMPTY_VALUE}</span>
          {/if}
        {/snippet}
      </Table>
    {/if}
  {/if}
</section>

<style lang="scss">
  .teachers {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  .name {
    font-weight: 500;
  }

  .muted {
    color: var(--color-text-muted);
  }
</style>
