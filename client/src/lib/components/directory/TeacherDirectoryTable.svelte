<script lang="ts">
  import { EmptyState, ListPopover, Pagination, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { ClassText, DirectoryText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { DirectoryTeacherState } from "#lib/stores/directory-list.svelte.ts";
  import { DIRECTORY_TEACHER_COLUMNS, DirectoryTeacherColumn, assignmentItem } from "#lib/utils/directory.ts";
  let { teachers }: { teachers: DirectoryTeacherState } = $props();
</script>

<div class="list">
  <SearchInput id="directory-teachers-search" label={DirectoryText.SEARCH_TEACHERS} placeholder={DirectoryText.SEARCH_TEACHERS_PLACEHOLDER} maxlength={LIMITS.DIRECTORY_SEARCH_MAX} clearLabel={DirectoryText.CLEAR_TEACHER_SEARCH} value={teachers.search} oninput={(value) => teachers.setSearch(value)} onsubmit={() => teachers.submitSearch()} />
  {#if teachers.data && teachers.data.items.length > 0}
    <Table columns={DIRECTORY_TEACHER_COLUMNS} rows={teachers.data.items} rowKey={(teacher) => teacher.person_id} caption={DirectoryText.TEACHER_CAPTION}>
      {#snippet cell(teacher, column)}
        {#if column.key === DirectoryTeacherColumn.TEACHER}{teacher.name}
        {:else if column.key === DirectoryTeacherColumn.EMAIL}{teacher.email}
        {:else if column.key === DirectoryTeacherColumn.UNIT}
          {#if teacher.units.length === 1}{teacher.units[0]?.name}
          {:else if teacher.units.length > 1}<ListPopover id="directory-units-{teacher.person_id}" label="{teacher.units.length} {DirectoryText.UNIT_MANY}" dialogLabel="{DirectoryText.UNIT_LIST}: {teacher.name}" groups={[{ items: teacher.units.map((unit) => ({ label: unit.name })) }]} />
          {:else}{ClassText.EMPTY_VALUE}{/if}
        {:else if column.key === DirectoryTeacherColumn.ASSIGNMENTS}
          {#if teacher.assignments.length === 1}{teacher.assignments[0]?.class_name}
          {:else if teacher.assignments.length > 1}<ListPopover id="directory-assignments-{teacher.person_id}" label="{teacher.assignments.length} {DirectoryText.ASSIGNMENT_MANY}" dialogLabel="{DirectoryText.ASSIGNMENT_LIST}: {teacher.name}" groups={[{ items: teacher.assignments.map(assignmentItem) }]} />
          {:else}{ClassText.EMPTY_VALUE}{/if}
        {:else if column.key === DirectoryTeacherColumn.SUPPORTED}{teacher.supported_students}
        {:else if column.key === DirectoryTeacherColumn.WAITING}{teacher.waiting}
        {:else if column.key === DirectoryTeacherColumn.IN_PROGRESS}{teacher.in_progress}
        {:else if column.key === DirectoryTeacherColumn.OVERDUE}{teacher.overdue}
        {:else}{teacher.completed}{/if}
      {/snippet}
    </Table>
    {#if teachers.slice}<Pagination id="directory-teachers" slice={teachers.slice} pageSize={teachers.pageSize} onpage={(page) => teachers.goTo(page)} onpagesize={(size) => teachers.setPageSize(size)} />{/if}
  {:else}
    <EmptyState title={DirectoryText.EMPTY_TEACHERS} />
  {/if}
</div>

<style lang="scss">.list { display: flex; flex-direction: column; gap: var(--space-4); }</style>
