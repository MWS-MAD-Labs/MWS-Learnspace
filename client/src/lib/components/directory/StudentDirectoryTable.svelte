<script lang="ts">
  import { EmptyState, FilterBar, Pagination, SearchInput, Select, Table } from "#lib/components/ui/index.ts";
  import { ClassText, DirectoryText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { DirectoryStudentState } from "#lib/stores/directory-list.svelte.ts";
  import { DIRECTORY_STUDENT_COLUMNS, DirectoryStudentColumn, directoryCount } from "#lib/utils/directory.ts";

  // The students known to Learnspace: search and unit in one bar, how many at its end.
  let { students }: { students: DirectoryStudentState } = $props();
</script>

{#snippet count()}{#if students.data}<span>{directoryCount(students.data.paging.total, DirectoryText.STUDENT_COUNT)}</span>{/if}{/snippet}

<div class="list">
  <FilterBar label={DirectoryText.FILTERS} end={count}>
    <SearchInput id="directory-students-search" label={DirectoryText.SEARCH_STUDENTS} placeholder={DirectoryText.SEARCH_STUDENTS_PLACEHOLDER} maxlength={LIMITS.DIRECTORY_SEARCH_MAX} clearLabel={DirectoryText.CLEAR_STUDENT_SEARCH} value={students.search} oninput={(value) => students.setSearch(value)} onsubmit={() => students.submitSearch()} />
    <Select id="directory-students-unit" label={DirectoryText.UNIT} hideLabel options={students.units} value={students.unit} onchange={(value) => void students.setUnit(value)} />
  </FilterBar>
  {#if students.data && students.data.items.length > 0}
    <Table columns={DIRECTORY_STUDENT_COLUMNS} rows={students.data.items} rowKey={(student) => student.id} caption={DirectoryText.STUDENT_CAPTION}>
      {#snippet cell(student, column)}
        {#if column.key === DirectoryStudentColumn.STUDENT}<span class="name">{student.full_name}</span>
        {:else if column.key === DirectoryStudentColumn.NIS}{student.nis ?? ClassText.EMPTY_VALUE}
        {:else if column.key === DirectoryStudentColumn.GRADE}{student.grade?.name ?? ClassText.EMPTY_VALUE}
        {:else if column.key === DirectoryStudentColumn.CLASS}{student.class?.name ?? ClassText.EMPTY_VALUE}
        {:else}{student.unit?.name ?? ClassText.EMPTY_VALUE}{/if}
      {/snippet}
      {#snippet footer()}
        {#if students.slice}<Pagination id="directory-students" slice={students.slice} pageSize={students.pageSize} onpage={(page) => students.goTo(page)} onpagesize={(size) => students.setPageSize(size)} />{/if}
      {/snippet}
    </Table>
  {:else}
    <EmptyState title={DirectoryText.EMPTY_STUDENTS} />
  {/if}
</div>

<style lang="scss">
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .name {
    font-weight: 600;
  }
</style>
