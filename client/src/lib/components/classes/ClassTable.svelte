<script lang="ts">
  import { Button, EmptyState, ListPopover, Pagination, SearchInput, Select, Table } from "#lib/components/ui/index.ts";
  import { ClassColumn, ClassFilterValue } from "#lib/constants/academic.ts";
  import { ClassTableText, ClassText, ListText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { classRoute } from "#lib/constants/routes.ts";
  import type { TableViewState } from "#lib/stores/table-view.svelte.ts";
  import type { ClassTableRow } from "#lib/utils/academic.ts";
  import type { AcademicYear } from "#lib/validation/academic.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";

  let {
    id,
    caption,
    columns,
    view,
    academicYears = [],
    academicYearId,
    grades = [],
    grade = ClassFilterValue.ALL,
    units = [],
    unit = ClassFilterValue.ALL,
    onAcademicYear,
    onGrade,
    onUnit,
    onReset,
  }: {
    id: string;
    caption: string;
    columns: readonly { key: string; label: string; sortable?: boolean }[];
    view: TableViewState<ClassTableRow>;
    academicYears?: AcademicYear[];
    academicYearId?: string;
    grades?: string[];
    grade?: string;
    units?: string[];
    unit?: string;
    onAcademicYear?: (value: string) => void;
    onGrade?: (value: string) => void;
    onUnit?: (value: string) => void;
    onReset?: () => void;
  } = $props();

  const hasFilters = $derived(onAcademicYear !== undefined);
  // A column of the grades beyond the first says nothing when no class has any.
  const shownColumns = $derived(columns.filter((column) => column.key !== ClassColumn.ADDITIONAL_GRADES || view.all.some((row) => row.additionalGrades.length > 0)));
  const yearOptions = $derived(academicYears.map((year) => ({ value: year.id, label: year.name })));
  const gradeOptions = $derived([{ value: ClassFilterValue.ALL, label: ClassTableText.ALL_GRADES }, ...grades.map((value) => ({ value, label: value }))]);
  const unitOptions = $derived([{ value: ClassFilterValue.ALL, label: ClassTableText.ALL_UNITS }, ...units.map((value) => ({ value, label: value }))]);
  const filtersChanged = $derived(Boolean(view.search || grade !== ClassFilterValue.ALL || unit !== ClassFilterValue.ALL));
</script>

<div class="class-table">
  <div class="toolbar">
    <SearchInput
      id="{id}-search"
      label={ClassTableText.SEARCH_LABEL}
      placeholder={ClassTableText.SEARCH_PLACEHOLDER}
      maxlength={LIMITS.SEARCH_MAX}
      clearLabel={ClassTableText.CLEAR_SEARCH}
      value={view.search}
      oninput={(value) => view.setSearch(value)}
    />
    {#if hasFilters && academicYearId}
      <div class="filters">
        <Select id="{id}-year" label={ClassTableText.ACADEMIC_YEAR} hideLabel options={yearOptions} value={academicYearId} onchange={(value) => onAcademicYear?.(value)} />
        <Select id="{id}-grade" label={ClassTableText.GRADE} hideLabel options={gradeOptions} value={grade} onchange={(value) => onGrade?.(value)} />
        <Select id="{id}-unit" label={ClassTableText.UNIT} hideLabel options={unitOptions} value={unit} onchange={(value) => onUnit?.(value)} />
        {#if filtersChanged}
          <Button label={ClassTableText.RESET_FILTERS} variant={ButtonVariant.GHOST} onclick={() => onReset?.()} />
        {/if}
      </div>
    {/if}
  </div>

  {#if view.slice.total === 0}
    <EmptyState title={view.search ? ClassTableText.NO_MATCH : ClassText.NO_CLASSES} />
  {:else}
    <Table
      columns={shownColumns}
      rows={view.slice.rows}
      rowKey={(row) => row.id}
      {caption}
      sort={view.sort}
      onsort={(key) => view.toggleSort(key)}
    >
      {#snippet cell(row, column)}
        {#if column.key === ClassColumn.NAME}
          <a class="class-link" href={classRoute(row.id)}>{row.name}</a>
        {:else if column.key === ClassColumn.ACADEMIC_YEAR}
          {row.academicYear ?? ClassText.EMPTY_VALUE}
        {:else if column.key === ClassColumn.GRADE}
          {row.grade}
        {:else if column.key === ClassColumn.ADDITIONAL_GRADES}
          {#if row.additionalGrades.length > 0}
            <ListPopover
              id="{id}-grades-{row.id}"
              label="{row.additionalGrades.length} {row.additionalGrades.length === 1 ? ListText.GRADE_ONE : ListText.GRADE_MANY}"
              dialogLabel="{ListText.GRADE_LIST}: {row.name}"
              groups={[{ items: row.additionalGrades.map((name) => ({ label: name })) }]}
            />
          {:else}
            {ClassText.EMPTY_VALUE}
          {/if}
        {:else if column.key === ClassColumn.UNIT}
          {row.unit ?? ClassText.NO_UNIT}
        {:else if column.key === ClassColumn.STUDENTS}
          {row.studentCount ?? ClassText.EMPTY_VALUE}
        {:else if column.key === ClassColumn.HOMEROOM}
          {#if row.homeroom.length === 1}
            {row.homeroom[0]}
          {:else if row.homeroom.length > 1}
            <ListPopover
              id="{id}-homeroom-{row.id}"
              label="{row.homeroom.length} {ListText.HOMEROOM_MANY}"
              dialogLabel="{ListText.HOMEROOM_LIST} {row.name}"
              groups={[{ items: row.homeroom.map((name) => ({ label: name })) }]}
            />
          {:else}
            {ClassText.EMPTY_VALUE}
          {/if}
        {:else if column.key === ClassColumn.ASSIGNMENT}
          {#if row.dutyItems.length > 0}
            <ListPopover
              id="{id}-duties-{row.id}"
              label="{row.dutyItems.length} {row.dutyItems.length === 1 ? ListText.ASSIGNMENT_ONE : ListText.ASSIGNMENT_MANY}"
              dialogLabel="{ListText.ASSIGNMENT_LIST}: {row.name}"
              groups={[{ items: row.dutyItems }]}
            />
          {:else}
            {ClassText.EMPTY_VALUE}
          {/if}
        {/if}
      {/snippet}
    </Table>
    <Pagination
      id="{id}-pagination"
      slice={view.slice}
      pageSize={view.pageSize}
      onpage={(page) => view.goTo(page)}
      onpagesize={(size) => view.setPageSize(size)}
    />
  {/if}
</div>

<style lang="scss">
  .class-table {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .toolbar,
  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .toolbar {
    justify-content: space-between;
  }

  .filters :global(.field) {
    min-width: 10rem;
  }

  .class-link {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }
</style>
