<script lang="ts">
  import AttendanceStatusText from "./AttendanceStatusText.svelte";
  import { Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { AttendanceStatus } from "#lib/constants/attendance.ts";
  import { AttendanceText, ClassText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { AttendanceDayState } from "#lib/stores/attendance-day.svelte.ts";

  let { attendance }: { attendance: AttendanceDayState } = $props();
</script>

<section class="review" aria-labelledby="attendance-review-title">
  <h2 id="attendance-review-title">{AttendanceText.EXCEPTIONS_TITLE}</h2>
  {#if attendance.exceptions.length === 0}
    <p class="muted">{AttendanceText.NO_EXCEPTIONS}</p>
  {:else}
    {#if attendance.hasErrors}
      <p class="hint" role="status">{AttendanceText.CHECK_NOTES}</p>
    {/if}
    <ul class="list">
      {#each attendance.exceptions as record (record.student.id)}
        {@const row = attendance.draft[record.student.id]}
        {@const errors = attendance.errors[record.student.id]}
        <li class="item">
          <div class="who">
            <span class="name">{record.student.full_name}</span>
            {#if row?.status}<AttendanceStatusText status={row.status} />{/if}
          </div>
          <div class="fields">
            {#if row?.status === AttendanceStatus.LATE}
              <div class="small-field">
                <TextInput
                  id="review-minutes-{record.student.id}"
                  label="{AttendanceText.MINUTES_LABEL}: {record.student.full_name}"
                  type={InputType.NUMBER}
                  min={LIMITS.MINUTES_LATE_MIN}
                  max={LIMITS.MINUTES_LATE_MAX}
                  value={row.minutes_late === null ? "" : String(row.minutes_late)}
                  error={errors?.minutes}
                  oninput={(value) => attendance.setMinutes(record.student.id, value)}
                />
              </div>
            {/if}
            <Textarea
              id="review-notes-{record.student.id}"
              label="{AttendanceText.NOTES_LABEL}: {record.student.full_name}"
              maxlength={LIMITS.ATTENDANCE_NOTES_MAX}
              value={row?.notes ?? ""}
              error={errors?.notes}
              oninput={(value) => attendance.setNotes(record.student.id, value)}
            />
          </div>
        </li>
      {/each}
    </ul>
  {/if}
  {#if attendance.unmarkedCount > 0}
    <p class="muted">{attendance.unmarkedCount} {ClassText.STUDENT_COUNT_MANY} {AttendanceText.UNMARKED_NOTE}</p>
  {/if}
</section>

<style lang="scss">
  .review {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .hint {
    margin: 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    box-shadow: inset 3px 0 0 var(--color-warning);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .item {
    display: grid;
    grid-template-columns: minmax(10rem, 14rem) 1fr;
    gap: var(--space-4);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .who {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
  }

  .name {
    font-weight: 500;
  }

  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .small-field {
    max-width: 10rem;
  }

  @include mobile {
    .item {
      grid-template-columns: 1fr;
    }
  }
</style>
