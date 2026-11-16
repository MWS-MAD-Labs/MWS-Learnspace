<script lang="ts">
  import { EmptyState, Pagination, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { ClassText, DirectoryText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { DirectoryStudentState } from "#lib/stores/directory-list.svelte.ts";
  import { DIRECTORY_STUDENT_COLUMNS, DirectoryStudentColumn } from "#lib/utils/directory.ts";
  let { students }: { students: DirectoryStudentState } = $props();
</script>

<div class="list">
  <SearchInput id="directory-students-search" label={DirectoryText.SEARCH_STUDENTS} placeholder={DirectoryText.SEARCH_STUDENTS_PLACEHOLDER} maxlength={LIMITS.DIRECTORY_SEARCH_MAX} clearLabel={DirectoryText.CLEAR_STUDENT_SEARCH} value={students.search} oninput={(value) => students.setSearch(value)} onsubmit={() => students.submitSearch()} />
  {#if students.data && students.data.items.length > 0}
    <Table columns={DIRECTORY_STUDENT_COLUMNS} rows={students.data.items} rowKey={(student) => student.id} caption={DirectoryText.STUDENT_CAPTION}>
      {#snippet cell(student, column)}
        {#if column.key === DirectoryStudentColumn.STUDENT}{student.full_name}
        {:else if column.key === DirectoryStudentColumn.NIS}{student.nis ?? ClassText.EMPTY_VALUE}
        {:else if column.key === DirectoryStudentColumn.GRADE}{student.grade?.name ?? ClassText.EMPTY_VALUE}
        {:else if column.key === DirectoryStudentColumn.CLASS}{student.class?.name ?? ClassText.EMPTY_VALUE}
        {:else}{student.unit?.name ?? ClassText.EMPTY_VALUE}{/if}
      {/snippet}
    </Table>
    {#if students.slice}<Pagination id="directory-students" slice={students.slice} pageSize={students.pageSize} onpage={(page) => students.goTo(page)} onpagesize={(size) => students.setPageSize(size)} />{/if}
  {:else}
    <EmptyState title={DirectoryText.EMPTY_STUDENTS} />
  {/if}
</div>

<style lang="scss">.list { display: flex; flex-direction: column; gap: var(--space-4); }</style>
