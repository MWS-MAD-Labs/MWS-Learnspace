<script lang="ts">
  import { Badge, EmptyState, ListPopover, Pagination, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { TEACHER_ROLE_LABEL } from "#lib/constants/academic.ts";
  import { ClassSubjectsText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { BadgeTone, PageSize, type TableColumn } from "#lib/constants/ui.ts";
  import { TableViewState } from "#lib/stores/table-view.svelte.ts";
  import { pillarText, SUBJECT_COLUMNS, SUBJECT_INITIAL_SORT, SubjectColumn, subjectSearchTexts, subjectSortValue, typeText } from "#lib/utils/class-subjects.ts";
  import type { ClassSubject } from "#lib/validation/roster.ts";

  // The subjects of a class and who teaches each. A subject with several teachers shows their count, which opens the list.
  let { subjects }: { subjects: readonly ClassSubject[] } = $props();

  const view = new TableViewState({ rows: () => subjects, searchTexts: subjectSearchTexts, sortValue: subjectSortValue, initialSort: SUBJECT_INITIAL_SORT });
  // Search and paging only matter when the subjects do not fit one page.
  const paged = $derived(subjects.length > Number(PageSize.SMALL));
</script>

{#snippet pages()}
  <Pagination id="class-subjects-pages" slice={view.slice} pageSize={view.pageSize} onpage={(page) => view.goTo(page)} onpagesize={(size) => view.setPageSize(size)} />
{/snippet}

<section class="subjects" aria-labelledby="class-subjects-title">
  <h2 id="class-subjects-title">{ClassSubjectsText.TITLE} ({subjects.length})</h2>
  {#if subjects.length === 0}
    <EmptyState title={ClassSubjectsText.NONE} />
  {:else}
    {#if paged}
      <SearchInput id="class-subjects-search" label={ClassSubjectsText.SEARCH} placeholder={ClassSubjectsText.SEARCH_PLACEHOLDER} maxlength={LIMITS.SEARCH_MAX} clearLabel="Clear search" value={view.search} oninput={(value) => view.setSearch(value)} />
    {/if}
    {#if view.slice.total === 0}
      <EmptyState title={ClassSubjectsText.NO_MATCH} />
    {:else}
      <Table footer={paged ? pages : undefined} columns={SUBJECT_COLUMNS} rows={view.slice.rows} rowKey={(row: ClassSubject) => row.subject.id} caption={ClassSubjectsText.CAPTION} sort={view.sort} onsort={(key) => view.toggleSort(key)}>
        {#snippet cell(row: ClassSubject, column: TableColumn)}
          {#if column.key === SubjectColumn.SUBJECT}
            <span class="name">{row.subject.name}</span>
            {#if row.subject.is_religion_subject}<Badge label="Religion" tone={BadgeTone.SUCCESS} compact />{/if}
          {:else if column.key === SubjectColumn.PILLAR}
            <span class:muted={row.subject.pillar === null}>{pillarText(row)}</span>
          {:else if column.key === SubjectColumn.GRADES}
            <ListPopover id="class-subject-grades-{row.subject.id}" label="{row.grades.length} {ClassSubjectsText.COLUMN_GRADES}" dialogLabel="{ClassSubjectsText.COLUMN_GRADES}: {row.subject.name}" groups={[{ items: row.grades.map((grade) => ({ label: grade.name })) }]} />
          {:else if column.key === SubjectColumn.TYPE}
            <Badge label={typeText(row)} tone={row.source === "SUBJECT_TEACHER" ? BadgeTone.PRIMARY : BadgeTone.NEUTRAL} />
          {:else if column.key === SubjectColumn.TEACHERS}
            {#if row.writers.length === 0}
              <span class="muted">{ClassSubjectsText.NO_TEACHER}</span>
            {:else if row.writers.length === 1}
              {row.writers[0]!.name}
            {:else}
              <ListPopover id="class-subject-teachers-{row.subject.id}" label="{row.writers.length} {ClassSubjectsText.COLUMN_TEACHERS}" dialogLabel="{ClassSubjectsText.TEACHERS_LIST} {row.subject.name}" groups={[{ items: row.writers.map((writer) => ({ label: writer.name, hint: TEACHER_ROLE_LABEL[writer.role] })) }]} />
            {/if}
          {/if}
        {/snippet}
      </Table>
    {/if}
  {/if}
</section>

<style lang="scss">
  .subjects {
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
