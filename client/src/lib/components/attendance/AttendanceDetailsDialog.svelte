<script lang="ts">
  import { ArrowRight } from "@lucide/svelte";
  import { Badge, Button, Dialog, ErrorState, InlineLoader, LongText, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ATTENDANCE_STATUS_OPTIONS, AttendanceStatus, SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { AttendanceText, ClassText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { AttendanceDayState } from "#lib/stores/attendance-day.svelte.ts";
  import { isOpenRow } from "#lib/utils/attendance.ts";
  import { HistoryKind } from "#lib/utils/attendance-history.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import AttendanceStatusText from "./AttendanceStatusText.svelte";

  let { attendance }: { attendance: AttendanceDayState } = $props();
</script>

<Dialog id="attendance-details" title={AttendanceText.DETAILS_TITLE} open={attendance.details !== null} onclose={() => attendance.closeDetails()} wide>
  {#if attendance.details}
    {@const details = attendance.details}
    {@const record = details.record}
    {@const row = attendance.draft[record.student.id]}
    {@const open = isOpenRow(record)}
    {@const errors = attendance.errors[record.student.id]}
    <header class="identity">
      <div class="who">
        <strong>{record.student.full_name}</strong>
        <span>{record.student.nis ?? ClassText.EMPTY_VALUE}</span>
      </div>
      <div class="badges">
        <Badge label={record.submitted ? AttendanceText.SUBMITTED_LABEL : AttendanceText.OPEN_LABEL} />
        {#if record.corrected}
          <Badge label={AttendanceText.CORRECTED} />
        {/if}
      </div>
    </header>

    {#if open && row}
      <Select
        id="details-status"
        label={AttendanceText.STATUS_LABEL}
        options={ATTENDANCE_STATUS_OPTIONS}
        value={row.status ?? undefined}
        placeholder={AttendanceText.STATUS_PLACEHOLDER}
        onchange={(status) => attendance.setStatus(record.student.id, status)}
      />
      {#if row.status === AttendanceStatus.LATE}
        <TextInput
          id="details-minutes"
          label={AttendanceText.MINUTES_LABEL}
          type={InputType.NUMBER}
          min={LIMITS.MINUTES_LATE_MIN}
          max={LIMITS.MINUTES_LATE_MAX}
          value={row.minutes_late === null ? "" : String(row.minutes_late)}
          error={errors?.minutes}
          oninput={(value) => attendance.setMinutes(record.student.id, value)}
        />
      {/if}
      {#if row.status}
        <Textarea
          id="details-notes"
          label={AttendanceText.NOTES_LABEL}
          maxlength={LIMITS.ATTENDANCE_NOTES_MAX}
          value={row.notes}
          error={errors?.notes}
          oninput={(value) => attendance.setNotes(record.student.id, value)}
        />
      {/if}
    {:else}
      <dl>
        <div>
          <dt>{AttendanceText.STATUS_LABEL}</dt>
          <dd>
            {#if record.status}
              <AttendanceStatusText status={record.status} />
            {:else}
              <span class="muted">{AttendanceText.NOT_RECORDED}</span>
            {/if}
          </dd>
        </div>
        <div><dt>{AttendanceText.MINUTES_LABEL}</dt><dd>{record.minutes_late ?? ClassText.EMPTY_VALUE}</dd></div>
        <div>
          <dt>{AttendanceText.NOTES_LABEL}</dt>
          <dd>{#if record.notes}<LongText text={record.notes} />{:else}<span class="muted">{ClassText.EMPTY_VALUE}</span>{/if}</dd>
        </div>
      </dl>
    {/if}

    {#if record.submitted}
      <section class="history" aria-labelledby="details-history-title">
        <h3 id="details-history-title">{AttendanceText.HISTORY}</h3>
        {#if details.historyStatus === LoadStatus.LOADING}
          <InlineLoader label={AttendanceText.HISTORY_LOADING} />
        {:else if details.historyStatus !== LoadStatus.OK}
          <ErrorState title={AttendanceText.HISTORY_FAILED} message={AttendanceText.HISTORY_FAILED_MESSAGE} compact />
        {:else if details.items.length === 0}
          <p class="muted">{AttendanceText.NO_HISTORY}</p>
        {:else}
          <ol>
            {#each details.items as item (item.key)}
              {@const { entry } = item}
              <li>
                <div class="entry-head">
                  <strong>{item.kind === HistoryKind.SUBMITTED ? AttendanceText.SUBMITTED_LABEL : AttendanceText.CORRECTED}</strong>
                  <span class="muted">{AttendanceText.CHANGED_BY} {entry.changed_by}, {formatSchoolDateTime(entry.changed_at, SCHOOL_TIME_ZONE)}</span>
                </div>
                <div class="change">
                  {#if entry.previous}
                    <AttendanceStatusText status={entry.previous.status} />
                    <ArrowRight size={14} aria-label={AttendanceText.CHANGED_TO} role="img" />
                  {/if}
                  <AttendanceStatusText status={entry.current.status} />
                  {#if entry.current.minutes_late !== null}
                    <span class="muted">{entry.current.minutes_late} {AttendanceText.MINUTES_UNIT}</span>
                  {/if}
                </div>
                {#if entry.current.notes}
                  <LongText text={entry.current.notes} />
                {/if}
                {#if entry.reason}
                  <p class="reason"><span class="muted">{AttendanceText.REASON_LABEL}</span></p>
                  <LongText text={entry.reason} />
                {/if}
                {#if record.can_edit && !item.latest}
                  <div class="restore">
                    <Button label={AttendanceText.RESTORE} variant={ButtonVariant.OUTLINE} onclick={() => attendance.restore(record, item.restoreRow)} />
                  </div>
                {/if}
              </li>
            {/each}
          </ol>
        {/if}
      </section>
    {/if}
  {/if}
  {#snippet footer()}
    <Button label={AttendanceText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={() => attendance.closeDetails()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .identity {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .who {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
    overflow-wrap: anywhere;

    span {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
  }

  .badges {
    display: flex;
    gap: var(--space-2);
  }

  dl {
    display: grid;
    gap: 0;
    margin: 0;
  }

  dl div {
    display: grid;
    grid-template-columns: 8rem minmax(0, 1fr);
    gap: var(--space-3);
    padding: var(--space-3) 0;
    border-top: 1px solid var(--color-border-subtle);
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 500;
  }

  dd {
    margin: 0;
    min-width: 0;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .history {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);

    h3 {
      margin: 0;
      font-size: var(--text-md);
    }
  }

  ol {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) 0 var(--space-3) var(--space-4);
    border-left: 2px solid var(--color-border);
    min-width: 0;
  }

  .entry-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2);
    overflow-wrap: anywhere;
  }

  .change {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .reason {
    margin: 0;
  }

  .restore {
    display: flex;
  }
</style>
