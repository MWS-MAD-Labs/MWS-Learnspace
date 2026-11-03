<script lang="ts">
  import { Button, Select, TextInput } from "#lib/components/ui/index.ts";
  import { ObservationAuditText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { ObservationAuditState } from "#lib/stores/observation-audit.svelte.ts";
  import { ACTION_OPTIONS } from "#lib/utils/observation-audit.ts";

  let { audit }: { audit: ObservationAuditState } = $props();
</script>

<form
  class="filters"
  onsubmit={(event) => {
    event.preventDefault();
    audit.applyChangedBy();
  }}
>
  <TextInput id="obs-audit-from" label={ObservationAuditText.FROM_LABEL} type={InputType.DATE} max={audit.today} value={audit.filters.from} oninput={(value) => audit.setFrom(value)} />
  <TextInput id="obs-audit-to" label={ObservationAuditText.TO_LABEL} type={InputType.DATE} max={audit.today} value={audit.filters.to} oninput={(value) => audit.setTo(value)} />
  <Select id="obs-audit-action" label={ObservationAuditText.ACTION_LABEL} options={ACTION_OPTIONS} value={audit.filters.action} onchange={(value) => audit.setAction(value)} />
  <div class="changed-by">
    <TextInput
      id="obs-audit-changed-by"
      label={ObservationAuditText.CHANGED_BY_LABEL}
      placeholder={ObservationAuditText.CHANGED_BY_PLACEHOLDER}
      maxlength={audit.maxChangedBy}
      showCount
      value={audit.changedByInput}
      oninput={(value) => audit.setChangedBy(value)}
    />
  </div>
  <div class="buttons">
    <Button label={ObservationAuditText.APPLY} type={ButtonType.SUBMIT} variant={ButtonVariant.OUTLINE} />
    {#if audit.changed}
      <Button label={ObservationAuditText.RESET} variant={ButtonVariant.GHOST} onclick={() => audit.reset()} />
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
