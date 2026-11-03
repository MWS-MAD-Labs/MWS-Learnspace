<script lang="ts">
  import { Button, Select, TextInput } from "#lib/components/ui/index.ts";
  import { AuditText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import type { AuditLogState } from "#lib/stores/audit-log.svelte.ts";
  import { AUDIT_KIND_OPTIONS } from "#lib/utils/audit.ts";

  let { audit }: { audit: AuditLogState } = $props();
</script>

<form
  class="filters"
  onsubmit={(event) => {
    event.preventDefault();
    audit.applyChangedBy();
  }}
>
  <TextInput id="audit-from" label={AuditText.FROM_LABEL} type={InputType.DATE} max={schoolToday()} value={audit.filters.from} oninput={(value) => audit.setFrom(value)} />
  <TextInput id="audit-to" label={AuditText.TO_LABEL} type={InputType.DATE} max={schoolToday()} value={audit.filters.to} oninput={(value) => audit.setTo(value)} />
  <Select id="audit-class" label={AuditText.CLASS_LABEL} options={audit.classOptions} value={audit.filters.classId} onchange={(value) => audit.setClass(value)} />
  <Select id="audit-kind" label={AuditText.KIND_LABEL} options={AUDIT_KIND_OPTIONS} value={audit.filters.kind} onchange={(value) => audit.setKind(value)} />
  <div class="changed-by">
    <TextInput
      id="audit-changed-by"
      label={AuditText.CHANGED_BY_LABEL}
      placeholder={AuditText.CHANGED_BY_PLACEHOLDER}
      maxlength={audit.maxChangedBy}
      showCount
      value={audit.changedByInput}
      oninput={(value) => audit.setChangedBy(value)}
    />
  </div>
  <div class="buttons">
    <Button label={AuditText.APPLY} type={ButtonType.SUBMIT} variant={ButtonVariant.OUTLINE} />
    {#if audit.changed}
      <Button label={AuditText.RESET} variant={ButtonVariant.GHOST} onclick={() => audit.reset()} />
    {/if}
  </div>
</form>

<style lang="scss">
  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--space-3);
  }

  .filters :global(.field) {
    min-width: 10rem;
  }

  .changed-by {
    min-width: 14rem;
  }

  .buttons {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding-top: 1.5rem;
  }
</style>
