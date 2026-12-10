<script lang="ts">
  import { Button, FilterBar, SearchInput, Select, TextInput } from "#lib/components/ui/index.ts";
  import { LayoutText, AuditText } from "#lib/constants/copy.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import type { AuditLogState } from "#lib/stores/audit-log.svelte.ts";
  import { AUDIT_KIND_OPTIONS } from "#lib/utils/audit.ts";

  let { audit }: { audit: AuditLogState } = $props();
</script>

<FilterBar label={LayoutText.FILTERS} onsubmit={() => audit.applySearch()}>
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
  <TextInput id="audit-from" label={AuditText.FROM_LABEL} type={InputType.DATE} max={schoolToday()} value={audit.filters.from} oninput={(value) => audit.setFrom(value)} />
  <TextInput id="audit-to" label={AuditText.TO_LABEL} type={InputType.DATE} max={schoolToday()} value={audit.filters.to} oninput={(value) => audit.setTo(value)} />
  <Select id="audit-class" label={AuditText.CLASS_LABEL} options={audit.classOptions} value={audit.filters.classId} onchange={(value) => audit.setClass(value)} />
  <Select id="audit-kind" label={AuditText.KIND_LABEL} options={AUDIT_KIND_OPTIONS} value={audit.filters.kind} onchange={(value) => audit.setKind(value)} />
  {#snippet end()}
    {#if audit.changed && audit.slice?.total !== 0}
      <Button label={AuditText.RESET} variant={ButtonVariant.GHOST} onclick={() => audit.reset()} />
    {/if}
  {/snippet}
</FilterBar>
