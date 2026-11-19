<script lang="ts">
  import { Badge, EmptyState, ErrorState, InlineLoader, ListPopover, Pagination, SearchInput, Select, Table } from "#lib/components/ui/index.ts";
  import { GENDER_LABEL, LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, RosterText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ALL, RosterColumn } from "#lib/constants/roster.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import type { StudentRosterState } from "#lib/stores/student-roster.svelte.ts";
  import { GENDER_FILTER_OPTIONS, STATUS_FILTER_OPTIONS, durationLabel, rosterColumns, statusLabel, statusTone } from "#lib/utils/roster.ts";

  type Props = {
    id: string;
    roster: StudentRosterState;
    today: string;
    // How long each student has had an open MTSS case, for someone who may read MTSS.
    showDuration: boolean;
    // Classes to narrow the list to, when a person works in more than one.
    classes?: readonly { id: string; name: string }[];
  };

  let { id, roster, today, showDuration, classes = [] }: Props = $props();

  const columns = $derived(rosterColumns(showDuration));
  const classOptions = $derived([{ value: ALL, label: RosterText.ALL_CLASSES }, ...classes.map((item) => ({ value: item.id, label: item.name }))]);
</script>

<div class="bar">
  {#if classes.length > 1}
    <Select id="{id}-class" label={RosterText.CLASS_FILTER} options={classOptions} value={roster.classFilter} onchange={(value) => roster.setClass(value)} />
  {/if}
  <Select id="{id}-gender" label={RosterText.GENDER_FILTER} options={[...GENDER_FILTER_OPTIONS]} value={roster.genderFilter} onchange={(value) => roster.setGender(value)} />
  <Select id="{id}-status" label={RosterText.STATUS_FILTER} options={[...STATUS_FILTER_OPTIONS]} value={roster.statusFilter} onchange={(value) => roster.setStatus(value)} />
  <SearchInput
    id="{id}-search"
    label={RosterText.SEARCH_STUDENTS}
    placeholder={RosterText.SEARCH_STUDENTS_PLACEHOLDER}
    value={roster.search}
    maxlength={LIMITS.ROSTER_SEARCH_MAX}
    clearLabel={RosterText.SEARCH_CLEAR}
    oninput={(value) => roster.setSearch(value)}
    onsubmit={() => roster.runSearch()}
    onclear={() => roster.clearSearch()}
  />
</div>

{#if roster.status === LoadStatus.OK && roster.data && roster.slice}
  {#if roster.slice.total === 0}
    <EmptyState
      title={roster.filtered ? RosterText.EMPTY_STUDENTS_FILTERED : RosterText.EMPTY_STUDENTS_TITLE}
      message={roster.filtered ? undefined : RosterText.EMPTY_STUDENTS_MESSAGE}
      variant={roster.filtered ? EmptyStateVariant.FILTER : EmptyStateVariant.DEFAULT}
    />
  {:else}
    <Table {columns} rows={roster.data.items} rowKey={(item) => item.id} caption={RosterText.STUDENTS_CAPTION} sort={roster.sort} onsort={(key) => roster.toggleSort(key)}>
      {#snippet cell(item, column)}
        {#if column.key === RosterColumn.NAME}
          {item.full_name}
        {:else if column.key === RosterColumn.NIS}
          {item.nis ?? ClassText.EMPTY_VALUE}
        {:else if column.key === RosterColumn.GRADE}
          {item.grade?.name ?? ClassText.EMPTY_VALUE}
        {:else if column.key === RosterColumn.GENDER}
          {GENDER_LABEL[item.gender]}
        {:else if column.key === RosterColumn.STATUS}
          <Badge label={statusLabel(item.is_active)} tone={statusTone(item.is_active)} />
        {:else if column.key === RosterColumn.SE_TEACHER}
          {#if item.se_teachers.length === 1}
            {item.se_teachers[0]!.is_you ? RosterText.YOU : item.se_teachers[0]!.name}
          {:else if item.se_teachers.length > 1}
            <ListPopover
              id="{id}-se-{item.id}"
              label="{item.se_teachers.length} {RosterText.SE_TEACHERS_MANY}"
              dialogLabel="{RosterText.SE_TEACHERS_LIST}: {item.full_name}"
              groups={[{ items: item.se_teachers.map((teacher) => ({ label: teacher.is_you ? RosterText.YOU : teacher.name })) }]}
            />
          {:else}
            {ClassText.EMPTY_VALUE}
          {/if}
        {:else if column.key === RosterColumn.DURATION}
          {durationLabel(item.open_since, today) || ClassText.EMPTY_VALUE}
        {/if}
      {/snippet}
    </Table>
    <Pagination id="{id}-pages" slice={roster.slice} pageSize={roster.pageSize} onpage={(page) => roster.goTo(page)} onpagesize={(size) => roster.setPageSize(size)} />
  {/if}
{:else if roster.status === LoadStatus.UNAVAILABLE || roster.status === LoadStatus.FORBIDDEN || roster.status === LoadStatus.NOT_FOUND}
  <ErrorState title={RosterText.FAILED_TITLE} onretry={() => roster.load()} />
{:else}
  <InlineLoader label={RosterText.LOADING} />
{/if}

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }
</style>
