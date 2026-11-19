<script lang="ts">
  import { Badge, EmptyState, ErrorState, InlineLoader, ListPopover, Pagination, SearchInput, Select, Table } from "#lib/components/ui/index.ts";
  import { GENDER_LABEL, LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, MtssText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssStudentColumn } from "#lib/constants/mtss.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import type { MtssRosterState } from "#lib/stores/mtss-roster.svelte.ts";
  import { GENDER_FILTER_OPTIONS, STATUS_FILTER_OPTIONS, STUDENT_COLUMNS, durationLabel, statusLabel, statusTone } from "#lib/utils/mtss.ts";
  import type { MtssClass } from "#lib/validation/mtss.ts";

  // A class filter shows when the person works in more than one class.
  let { roster, today, classes = [] }: { roster: MtssRosterState; today: string; classes?: readonly MtssClass[] } = $props();

  const classOptions = $derived([{ value: "ALL", label: MtssText.ALL_CLASSES }, ...classes.map((item) => ({ value: item.id, label: item.name }))]);
</script>

<div class="bar">
  {#if classes.length > 1}
    <Select id="mtss-class" label={MtssText.CLASS_FILTER} options={classOptions} value={roster.classFilter} onchange={(value) => roster.setClass(value)} />
  {/if}
  <Select id="mtss-gender" label={MtssText.GENDER_FILTER} options={[...GENDER_FILTER_OPTIONS]} value={roster.genderFilter} onchange={(value) => roster.setGender(value)} />
  <Select id="mtss-status" label={MtssText.STATUS_FILTER} options={[...STATUS_FILTER_OPTIONS]} value={roster.statusFilter} onchange={(value) => roster.setStatus(value)} />
  <SearchInput
    id="mtss-student-search"
    label={MtssText.SEARCH_STUDENTS}
    placeholder={MtssText.SEARCH_STUDENTS_PLACEHOLDER}
    value={roster.search}
    maxlength={LIMITS.MTSS_SEARCH_MAX}
    clearLabel={MtssText.SEARCH_CLEAR}
    oninput={(value) => roster.setSearch(value)}
    onsubmit={() => roster.runSearch()}
    onclear={() => roster.clearSearch()}
  />
</div>

{#if roster.status === LoadStatus.OK && roster.data && roster.slice}
  {#if roster.slice.total === 0}
    <EmptyState
      title={roster.filtered ? MtssText.EMPTY_STUDENTS_FILTERED : MtssText.EMPTY_STUDENTS_TITLE}
      message={roster.filtered ? undefined : MtssText.EMPTY_STUDENTS_MESSAGE}
      variant={roster.filtered ? EmptyStateVariant.FILTER : EmptyStateVariant.DEFAULT}
    />
  {:else}
    <Table columns={STUDENT_COLUMNS} rows={roster.data.items} rowKey={(item) => item.id} caption={MtssText.STUDENTS_CAPTION} sort={roster.sort ? { key: roster.sort.key, direction: roster.sort.direction } : null} onsort={(key) => roster.toggleSort(key)}>
      {#snippet cell(item, column)}
        {#if column.key === MtssStudentColumn.NAME}
          {item.full_name}
        {:else if column.key === MtssStudentColumn.NIS}
          {item.nis ?? ""}
        {:else if column.key === MtssStudentColumn.GRADE}
          {item.grade?.name ?? ""}
        {:else if column.key === MtssStudentColumn.GENDER}
          {GENDER_LABEL[item.gender]}
        {:else if column.key === MtssStudentColumn.STATUS}
          <Badge label={statusLabel(item.is_active)} tone={statusTone(item.is_active)} />
        {:else if column.key === MtssStudentColumn.SE_TEACHER}
          {#if item.se_teachers.length === 1}
            {item.se_teachers[0]!.is_you ? MtssText.YOU : item.se_teachers[0]!.name}
          {:else if item.se_teachers.length > 1}
            <ListPopover
              id="mtss-se-{item.id}"
              label="{item.se_teachers.length} {MtssText.SE_TEACHERS_MANY}"
              dialogLabel="{MtssText.SE_TEACHERS_LIST}: {item.full_name}"
              groups={[{ items: item.se_teachers.map((teacher) => ({ label: teacher.is_you ? MtssText.YOU : teacher.name })) }]}
            />
          {/if}
        {:else if column.key === MtssStudentColumn.DURATION}
          {durationLabel(item.open_since, today) || ClassText.EMPTY_VALUE}
        {/if}
      {/snippet}
    </Table>
    <Pagination id="mtss-students" slice={roster.slice} pageSize={roster.pageSize} onpage={(page) => roster.goTo(page)} onpagesize={(size) => roster.setPageSize(size)} />
  {/if}
{:else if roster.status === LoadStatus.UNAVAILABLE || roster.status === LoadStatus.FORBIDDEN || roster.status === LoadStatus.NOT_FOUND}
  <ErrorState title={MtssText.FAILED_TITLE} onretry={() => roster.load()} />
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
</style>
