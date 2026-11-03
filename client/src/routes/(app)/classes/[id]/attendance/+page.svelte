<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import AttendanceCorrectionDialog from "#lib/components/attendance/AttendanceCorrectionDialog.svelte";
  import AttendanceBulkDialog from "#lib/components/attendance/AttendanceBulkDialog.svelte";
  import AttendanceDateBar from "#lib/components/attendance/AttendanceDateBar.svelte";
  import AttendanceDetailsDialog from "#lib/components/attendance/AttendanceDetailsDialog.svelte";
  import AttendanceProgressNotice from "#lib/components/attendance/AttendanceProgressNotice.svelte";
  import AttendanceSummary from "#lib/components/attendance/AttendanceSummary.svelte";
  import AttendanceTable from "#lib/components/attendance/AttendanceTable.svelte";
  import { BulkActionBar, Button, EmptyState, InlineLoader, Pagination, SearchInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AttendanceQuery } from "#lib/constants/api.ts";
  import { AttendanceText, ButtonLabel, ClassText, attendanceSelectionCopy } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { AttendanceDayState, defaultAttendanceDate, schoolToday } from "#lib/stores/attendance-day.svelte.ts";

  const attendance = $derived(new AttendanceDayState(page.params.id ?? ""));
  const date = $derived(page.url.searchParams.get(AttendanceQuery.DATE) ?? defaultAttendanceDate());

  // load() reads its own state before it awaits; untrack keeps those reads from re-running it.
  $effect(() => {
    const state = attendance;
    const day = date;
    untrack(() => state.load(day));
  });
</script>

<section class="attendance">
  <AttendanceDateBar
    date={attendance.date || date}
    today={schoolToday()}
    min={attendance.year?.start_date}
    onpick={(next) => attendance.requestDate(next)}
  />

  {#if attendance.status === LoadStatus.OK && attendance.day}
    {#if attendance.progress}
      <AttendanceProgressNotice progress={attendance.progress} />
    {/if}
    <AttendanceSummary summary={attendance.summary} />

    {#if attendance.day.records.length === 0}
      <EmptyState title={AttendanceText.NO_STUDENTS} />
    {:else}
      <SearchInput
        id="attendance-search"
        label={ClassText.SEARCH_LABEL}
        placeholder={ClassText.SEARCH_PLACEHOLDER}
        value={attendance.view.search}
        maxlength={LIMITS.SEARCH_MAX}
        clearLabel={ClassText.CLEAR_STUDENT_SEARCH}
        oninput={(value) => attendance.view.setSearch(value)}
      />
      {#if attendance.selection.count > 0}
        <BulkActionBar count={attendance.selection.count} label={AttendanceText.SELECTED}>
          {#snippet actions()}
            <Button label={AttendanceText.SET_STATUS} onclick={() => attendance.selection.openBulk()} />
            {#if attendance.selection.unselectedMatching > 0}
              <Button
                label={attendanceSelectionCopy.selectAll(attendance.selection.matchingCount)}
                variant={ButtonVariant.OUTLINE}
                onclick={() => attendance.selection.selectAllMatching()}
              />
            {/if}
            <Button label={AttendanceText.CLEAR_SELECTION} variant={ButtonVariant.GHOST} onclick={() => attendance.selection.clear()} />
          {/snippet}
        </BulkActionBar>
      {/if}
      {#if attendance.view.slice.total === 0}
        <EmptyState title={ClassText.NO_MATCH} />
      {:else}
        <AttendanceTable {attendance} caption={AttendanceText.STATUS_LABEL} />
        <Pagination
          id="attendance"
          slice={attendance.view.slice}
          pageSize={attendance.view.pageSize}
          onpage={(nextPage) => attendance.view.goTo(nextPage)}
          onpagesize={(size) => attendance.view.setPageSize(size)}
        />
      {/if}

      {#if attendance.hasOpenRows}
        <div class="actions">
          {#if attendance.conflict}
            <Button label={AttendanceText.RELOAD} variant={ButtonVariant.OUTLINE} onclick={() => attendance.reloadKeepingDraft()} />
          {/if}
          <Button
            label={AttendanceText.SUBMIT}
            loading={attendance.saving}
            disabled={!attendance.dirty || attendance.hasErrors}
            onclick={() => attendance.submit()}
          />
        </div>
      {/if}
    {/if}
    <AttendanceCorrectionDialog {attendance} />
    <AttendanceDetailsDialog {attendance} />
    <AttendanceBulkDialog {attendance} />
  {:else if attendance.status === LoadStatus.INVALID}
    <EmptyState title={attendance.dateError ?? AttendanceText.INVALID_DATE} />
  {:else if attendance.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if attendance.status === LoadStatus.NOT_FOUND}
    <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
  {:else if attendance.status === LoadStatus.UNAVAILABLE}
    <EmptyState title={ClassText.FAILED_TITLE} message={ClassText.FAILED_MESSAGE}>
      {#snippet action()}
        <Button label={ButtonLabel.TRY_AGAIN} onclick={() => attendance.reload()} />
      {/snippet}
    </EmptyState>
  {:else}
    <InlineLoader label={AttendanceText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .attendance {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
