<script lang="ts">
  import { Button, FilterBar, SearchInput, Select, TextInput } from "#lib/components/ui/index.ts";
  import { LayoutText, ObservationAuditText } from "#lib/constants/copy.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { ObservationAuditState } from "#lib/stores/observation-audit.svelte.ts";
  import { ACTION_OPTIONS, observationAuditCount } from "#lib/utils/observation-audit.ts";

  let { audit }: { audit: ObservationAuditState } = $props();
</script>

<FilterBar label={LayoutText.FILTERS} onsubmit={() => audit.applySearch()}>
  <div class="date"><TextInput id="obs-audit-from" label={ObservationAuditText.FROM_LABEL} hideLabel prefix={ObservationAuditText.FROM_LABEL} type={InputType.DATE} max={audit.today} value={audit.filters.from} oninput={(value) => audit.setFrom(value)} /></div>
  <div class="date"><TextInput id="obs-audit-to" label={ObservationAuditText.TO_LABEL} hideLabel prefix={ObservationAuditText.TO_LABEL} type={InputType.DATE} max={audit.today} value={audit.filters.to} oninput={(value) => audit.setTo(value)} /></div>
  <Select id="obs-audit-action" label={ObservationAuditText.ACTION_LABEL} hideLabel prefix={ObservationAuditText.ACTION_LABEL} options={ACTION_OPTIONS} value={audit.filters.action} onchange={(value) => audit.setAction(value)} />
  <SearchInput
    id="obs-audit-search"
    label={ObservationAuditText.SEARCH_LABEL}
    placeholder={ObservationAuditText.SEARCH_PLACEHOLDER}
    maxlength={audit.maxSearch}
    clearLabel={ObservationAuditText.CLEAR_SEARCH}
    submitLabel={ObservationAuditText.SEARCH_SUBMIT}
    value={audit.searchInput}
    oninput={(value) => audit.setSearch(value)}
    onsubmit={() => audit.applySearch()}
    onclear={() => audit.clearSearch()}
  />
  {#snippet end()}
    {#if audit.changed && audit.slice?.total !== 0}
      <Button label={ObservationAuditText.RESET_SHORT} ariaLabel={ObservationAuditText.RESET} title={ObservationAuditText.RESET} variant={ButtonVariant.GHOST} onclick={() => audit.reset()} />
    {/if}
    {#if audit.slice}<span class="count">{observationAuditCount(audit.slice.total)}</span>{/if}
  {/snippet}
</FilterBar>

<style lang="scss">
  .date {
    width: 10.5rem;
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
