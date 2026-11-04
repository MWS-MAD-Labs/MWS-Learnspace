<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import AttendanceCorrectionDialog from "#lib/components/attendance/AttendanceCorrectionDialog.svelte";
  import AttendanceDateBar from "#lib/components/attendance/AttendanceDateBar.svelte";
  import AttendanceDetailsDialog from "#lib/components/attendance/AttendanceDetailsDialog.svelte";
  import AttendanceReview from "#lib/components/attendance/AttendanceReview.svelte";
  import AttendanceProgressNotice from "#lib/components/attendance/AttendanceProgressNotice.svelte";
  import AttendanceSummary from "#lib/components/attendance/AttendanceSummary.svelte";
  import AttendanceTable from "#lib/components/attendance/AttendanceTable.svelte";
  import { BulkActionBar, Button, EmptyState, ErrorState, InlineLoader, Pagination, SearchInput, Stepper } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AttendanceQuery } from "#lib/constants/api.ts";
  import { ATTENDANCE_STATUS_LABEL, ATTENDANCE_STEPS, AttendanceStatus, AttendanceStep } from "#lib/constants/attendance.ts";
  import { AttendanceText, ClassTableText, ClassText, attendanceSelectionCopy } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { AttendanceDayState, defaultAttendanceDate, schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { classRoute } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { submitSummary } from "#lib/utils/attendance.ts";
  import { canUseAttendanceTab } from "#lib/utils/class-tabs.ts";

  const attendance = $derived(new AttendanceDayState(page.params.id ?? ""));
  const date = $derived(page.url.searchParams.get(AttendanceQuery.DATE) ?? defaultAttendanceDate());

  // Someone who only reads has no Attendance tab, so the address goes to Students too.
  $effect(() => {
    const user = session.user;
    if (user && !canUseAttendanceTab(user.permissions)) void goto(classRoute(page.params.id ?? ""), { replaceState: true });
  });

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
      {#if attendance.hasOpenRows}
        <Stepper label={AttendanceText.STEPS_LABEL} steps={ATTENDANCE_STEPS} current={attendance.step} />
      {/if}

      {#if !attendance.hasOpenRows || attendance.step === AttendanceStep.MARK}
        {#if attendance.hasOpenRows}
          <div class="mark-all">
            <Button label={AttendanceText.MARK_ALL_PRESENT} variant={ButtonVariant.OUTLINE} disabled={attendance.saving} onclick={() => attendance.markAllPresent()} />
          </div>
        {/if}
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
              <span class="set-label">{AttendanceText.SET_STATUS}</span>
              {#each Object.values(AttendanceStatus) as status (status)}
                <Button label={ATTENDANCE_STATUS_LABEL[status]} variant={ButtonVariant.OUTLINE} onclick={() => attendance.selection.applyStatus(status)} />
              {/each}
              {#if attendance.selection.unselectedMatching > 0}
                <Button
                  label={attendanceSelectionCopy.selectAll(attendance.selection.matchingCount)}
                  variant={ButtonVariant.GHOST}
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
            <Button label={AttendanceText.REVIEW} disabled={!attendance.canContinue} onclick={() => attendance.next()} />
          </div>
        {/if}
      {:else if attendance.step === AttendanceStep.REVIEW}
        <AttendanceReview {attendance} />
        <div class="actions">
          <Button label={AttendanceText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => attendance.back()} />
          <Button label={AttendanceText.CONTINUE} disabled={!attendance.canContinue} onclick={() => attendance.next()} />
        </div>
      {:else}
        <p class="ready">{AttendanceText.SUBMIT_READY} {submitSummary(attendance.draftReadyCount)}</p>
        <div class="actions">
          <Button label={AttendanceText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => attendance.back()} />
          {#if attendance.conflict}
            <Button label={AttendanceText.RELOAD} variant={ButtonVariant.OUTLINE} onclick={() => attendance.reloadKeepingDraft()} />
          {/if}
          <Button
            label={AttendanceText.SUBMIT}
            loading={attendance.saving}
            disabled={!attendance.dirty || attendance.hasErrors}
            onclick={() => attendance.submit({ ask: false })}
          />
        </div>
      {/if}
    {/if}
    <AttendanceCorrectionDialog {attendance} />
    <AttendanceDetailsDialog {attendance} />
  {:else if attendance.status === LoadStatus.INVALID}
    <EmptyState title={attendance.dateError ?? AttendanceText.INVALID_DATE} />
  {:else if attendance.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if attendance.status === LoadStatus.NOT_FOUND}
    <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
  {:else if attendance.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={ClassTableText.ATTENDANCE_FAILED} onretry={() => attendance.reload()} />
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

  .mark-all,
  .set-label {
    font-size: var(--text-sm);
  }

  .ready {
    margin: 0;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
