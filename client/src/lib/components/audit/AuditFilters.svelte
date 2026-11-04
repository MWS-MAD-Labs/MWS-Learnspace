<script lang="ts">
  import { Button, SearchInput, Select, TextInput } from "#lib/components/ui/index.ts";
  import { AuditText } from "#lib/constants/copy.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import type { AuditLogState } from "#lib/stores/audit-log.svelte.ts";
  import { AUDIT_KIND_OPTIONS } from "#lib/utils/audit.ts";

  let { audit }: { audit: AuditLogState } = $props();
</script>

<form
  class="filters"
  onsubmit={(event) => {
    event.preventDefault();
    audit.applySearch();
  }}
>
  <TextInput id="audit-from" label={AuditText.FROM_LABEL} type={InputType.DATE} max={schoolToday()} value={audit.filters.from} oninput={(value) => audit.setFrom(value)} />
  <TextInput id="audit-to" label={AuditText.TO_LABEL} type={InputType.DATE} max={schoolToday()} value={audit.filters.to} oninput={(value) => audit.setTo(value)} />
  <Select id="audit-class" label={AuditText.CLASS_LABEL} options={audit.classOptions} value={audit.filters.classId} onchange={(value) => audit.setClass(value)} />
  <Select id="audit-kind" label={AuditText.KIND_LABEL} options={AUDIT_KIND_OPTIONS} value={audit.filters.kind} onchange={(value) => audit.setKind(value)} />
  <div class="search-field">
    <SearchInput
      id="audit-search"
      label={AuditText.SEARCH_LABEL}
      placeholder={AuditText.SEARCH_PLACEHOLDER}
      maxlength={audit.maxSearch}
      clearLabel={AuditText.CLEAR_SEARCH}
      submitLabel={AuditText.SEARCH_SUBMIT}
      hideLabel={false}
      value={audit.searchInput}
      oninput={(value) => audit.setSearch(value)}
      onsubmit={() => audit.applySearch()}
      onclear={() => audit.clearSearch()}
    />
  </div>
  <div class="buttons">
    {#if audit.changed && audit.slice?.total !== 0}
      <Button label={AuditText.RESET} variant={ButtonVariant.GHOST} onclick={() => audit.reset()} />
    {/if}
  </div>
</form>

<style lang="scss">
  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }

  .filters :global(.field) {
    min-width: 10rem;
  }

  .search-field {
    flex: 1 1 20rem;
    min-width: min(20rem, 100%);
  }

  .buttons {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
</style>
