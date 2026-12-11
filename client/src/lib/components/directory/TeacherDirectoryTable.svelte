<script lang="ts">
  import { EmptyState, FilterBar, ListPopover, Pagination, SearchInput, Select, Table } from "#lib/components/ui/index.ts";
  import { DirectoryText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { DirectoryTeacherState } from "#lib/stores/directory-list.svelte.ts";
  import { DIRECTORY_TEACHER_COLUMNS, DirectoryTeacherColumn, assignmentItem, directoryCount } from "#lib/utils/directory.ts";

  // The teachers known to Learnspace: search and unit in one bar, how many at its end, and a count that opens the list where a teacher has many.
  let { teachers }: { teachers: DirectoryTeacherState } = $props();
</script>

{#snippet count()}{#if teachers.data}<span>{directoryCount(teachers.data.paging.total, DirectoryText.TEACHER_COUNT)}</span>{/if}{/snippet}

<div class="list">
  <FilterBar label={DirectoryText.FILTERS} end={count}>
    <SearchInput id="directory-teachers-search" label={DirectoryText.SEARCH_TEACHERS} placeholder={DirectoryText.SEARCH_TEACHERS_PLACEHOLDER} maxlength={LIMITS.DIRECTORY_SEARCH_MAX} clearLabel={DirectoryText.CLEAR_TEACHER_SEARCH} value={teachers.search} oninput={(value) => teachers.setSearch(value)} onsubmit={() => teachers.submitSearch()} />
    <Select id="directory-teachers-unit" label={DirectoryText.UNIT} hideLabel options={teachers.units} value={teachers.unit} onchange={(value) => void teachers.setUnit(value)} />
  </FilterBar>
  {#if teachers.data && teachers.data.items.length > 0}
    <Table columns={DIRECTORY_TEACHER_COLUMNS} rows={teachers.data.items} rowKey={(teacher) => teacher.person_id} caption={DirectoryText.TEACHER_CAPTION}>
      {#snippet cell(teacher, column)}
        {#if column.key === DirectoryTeacherColumn.TEACHER}<span class="name">{teacher.name}</span>
        {:else if column.key === DirectoryTeacherColumn.EMAIL}<span class="muted">{teacher.email}</span>
        {:else if column.key === DirectoryTeacherColumn.ASSIGNMENTS}
          {#if teacher.assignments.length > 0}<ListPopover id="directory-assignments-{teacher.person_id}" label={String(teacher.assignments.length)} dialogLabel="{DirectoryText.ASSIGNMENT_LIST}: {teacher.name}" groups={[{ items: teacher.assignments.map(assignmentItem) }]} />{:else}0{/if}
        {:else if column.key === DirectoryTeacherColumn.UNITS}
          {#if teacher.units.length > 0}<ListPopover id="directory-units-{teacher.person_id}" label={String(teacher.units.length)} dialogLabel="{DirectoryText.UNIT_LIST}: {teacher.name}" groups={[{ items: teacher.units.map((unit) => ({ label: unit.name })) }]} />{:else}0{/if}
        {:else}{teacher.supported_students}{/if}
      {/snippet}
      {#snippet footer()}
        {#if teachers.slice}<Pagination id="directory-teachers" slice={teachers.slice} pageSize={teachers.pageSize} onpage={(page) => teachers.goTo(page)} onpagesize={(size) => teachers.setPageSize(size)} />{/if}
      {/snippet}
    </Table>
  {:else}
    <EmptyState title={DirectoryText.EMPTY_TEACHERS} />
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

  .muted {
    color: var(--color-text-muted);
  }
</style>
