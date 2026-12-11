<script lang="ts">
  import { Badge, Button, EmptyState, FilterBar, ListPopover, Pagination, SearchInput, Select, Table } from "#lib/components/ui/index.ts";
  import { ClassAttendanceState, ClassColumn, ClassFilterValue } from "#lib/constants/academic.ts";
  import { ClassTableText, ClassText, LayoutText, ListText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { classRoute } from "#lib/constants/routes.ts";
  import type { TableViewState } from "#lib/stores/table-view.svelte.ts";
  import { CLASS_ATTENDANCE_LABEL, CLASS_ATTENDANCE_TONE, type ClassTableRow } from "#lib/utils/academic.ts";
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
    meta,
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
    // The year and the counts, at the end of the filters.
    meta?: string;
  } = $props();

  const hasFilters = $derived(onAcademicYear !== undefined);
  // A column of the grades beyond the first says nothing when no class has any.
  const shownColumns = $derived(columns.filter((column) => column.key !== ClassColumn.ADDITIONAL_GRADES || view.all.some((row) => row.additionalGrades.length > 0)));
  const yearOptions = $derived(academicYears.map((year) => ({ value: year.id, label: year.name })));
  const gradeOptions = $derived([{ value: ClassFilterValue.ALL, label: ClassTableText.ALL_GRADES }, ...grades.map((value) => ({ value, label: value }))]);
  const unitOptions = $derived([{ value: ClassFilterValue.ALL, label: ClassTableText.ALL_UNITS }, ...units.map((value) => ({ value, label: value }))]);
  const filtersChanged = $derived(Boolean(view.search || grade !== ClassFilterValue.ALL || unit !== ClassFilterValue.ALL));
</script>

{#snippet metaText()}<span>{meta}</span>{/snippet}

<div class="class-table">
  <FilterBar label={LayoutText.FILTERS} end={meta ? metaText : undefined}>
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
      <Select id="{id}-year" label={ClassTableText.ACADEMIC_YEAR} hideLabel options={yearOptions} value={academicYearId} onchange={(value) => onAcademicYear?.(value)} />
      <Select id="{id}-grade" label={ClassTableText.GRADE} hideLabel options={gradeOptions} value={grade} onchange={(value) => onGrade?.(value)} />
      <Select id="{id}-unit" label={ClassTableText.UNIT} hideLabel options={unitOptions} value={unit} onchange={(value) => onUnit?.(value)} />
      {#if filtersChanged}
        <Button label={ClassTableText.RESET_FILTERS} variant={ButtonVariant.GHOST} onclick={() => onReset?.()} />
      {/if}
    {/if}
  </FilterBar>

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
          {#if row.homeroom.length > 0}
            {row.homeroom[0]}
            {#if row.homeroom.length > 1}
              <span class="more">
                <ListPopover
                  id="{id}-homeroom-{row.id}"
                  label="+{row.homeroom.length - 1}"
                  dialogLabel="{ListText.HOMEROOM_LIST} {row.name}"
                  groups={[{ items: row.homeroom.map((name) => ({ label: name })) }]}
                />
              </span>
            {/if}
          {:else}
            {ClassText.EMPTY_VALUE}
          {/if}
        {:else if column.key === ClassColumn.PRESENT_TODAY}
          {row.today && row.today.state !== ClassAttendanceState.NOT_STARTED ? row.today.present : ClassText.EMPTY_VALUE}
        {:else if column.key === ClassColumn.ATTENDANCE}
          {#if row.today}
            <Badge label={CLASS_ATTENDANCE_LABEL[row.today.state]} tone={CLASS_ATTENDANCE_TONE[row.today.state]} />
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
      {#snippet footer()}
        <Pagination
          id="{id}-pagination"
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
  .class-table {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  // "+1" beside the first homeroom teacher is quiet, as in the mockup.
  .more {
    margin-left: var(--space-1);

    :global(.trigger) {
      color: var(--color-text-muted);
      font-weight: 400;
    }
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
