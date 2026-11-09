<script lang="ts">
  import { ArrowRight } from "@lucide/svelte";
  import AttendanceStatusText from "#lib/components/attendance/AttendanceStatusText.svelte";
  import { Badge, Button, Dialog, LongText } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { AttendanceText, AuditText, ClassText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { AuditLogState } from "#lib/stores/audit-log.svelte.ts";
  import { AUDIT_KIND_LABEL } from "#lib/utils/audit.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";

  let { audit }: { audit: AuditLogState } = $props();
</script>

<Dialog id="audit-details" title={AuditText.DETAILS_TITLE} open={audit.details !== null} onclose={() => audit.closeDetails()} wide>
  {#if audit.details}
    {@const item = audit.details}
    <header class="identity">
      <div class="who">
        <strong>{item.student.full_name}</strong>
        <span>{item.student.nis ?? ClassText.EMPTY_VALUE}</span>
      </div>
      <Badge label={AUDIT_KIND_LABEL[item.kind]} dot={false} />
    </header>
    <dl>
      <div><dt>{AuditText.CLASS_FIELD}</dt><dd>{item.class.name}</dd></div>
      <div><dt>{AuditText.DATE_FIELD}</dt><dd>{item.attendance_date}</dd></div>
      <div><dt>{AuditText.WHEN_FIELD}</dt><dd>{formatSchoolDateTime(item.changed_at, SCHOOL_TIME_ZONE)}</dd></div>
      <div><dt>{AuditText.BY_FIELD}</dt><dd class="wrap">{item.changed_by}</dd></div>
      <div>
        <dt>{AuditText.CHANGE_FIELD}</dt>
        <dd class="change">
          {#if item.previous}
            <AttendanceStatusText status={item.previous.status} />
            <ArrowRight size={14} aria-label={AttendanceText.CHANGED_TO} role="img" />
          {/if}
          <AttendanceStatusText status={item.current.status} />
        </dd>
      </div>
      <div><dt>{AuditText.MINUTES_FIELD}</dt><dd>{item.current.minutes_late ?? ClassText.EMPTY_VALUE}</dd></div>
      <div>
        <dt>{AuditText.NOTES_FIELD}</dt>
        <dd>{#if item.current.notes}<LongText text={item.current.notes} />{:else}<span class="muted">{ClassText.EMPTY_VALUE}</span>{/if}</dd>
      </div>
      <div>
        <dt>{AuditText.REASON_FIELD}</dt>
        <dd>{#if item.reason}<LongText text={item.reason} />{:else}<span class="muted">{ClassText.EMPTY_VALUE}</span>{/if}</dd>
      </div>
    </dl>
  {/if}
  {#snippet footer()}
    <Button label={AttendanceText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={() => audit.closeDetails()} />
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

  dl {
    display: grid;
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

  .wrap {
    overflow-wrap: anywhere;
  }

  .change {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
