<script lang="ts">
  import { Button, SearchInput, Select, TextInput } from "#lib/components/ui/index.ts";
  import { ObservationAuditText } from "#lib/constants/copy.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { ObservationAuditState } from "#lib/stores/observation-audit.svelte.ts";
  import { ACTION_OPTIONS } from "#lib/utils/observation-audit.ts";

  let { audit }: { audit: ObservationAuditState } = $props();
</script>

<form
  class="filters"
  onsubmit={(event) => {
    event.preventDefault();
    audit.applySearch();
  }}
>
  <TextInput id="obs-audit-from" label={ObservationAuditText.FROM_LABEL} type={InputType.DATE} max={audit.today} value={audit.filters.from} oninput={(value) => audit.setFrom(value)} />
  <TextInput id="obs-audit-to" label={ObservationAuditText.TO_LABEL} type={InputType.DATE} max={audit.today} value={audit.filters.to} oninput={(value) => audit.setTo(value)} />
  <Select id="obs-audit-action" label={ObservationAuditText.ACTION_LABEL} options={ACTION_OPTIONS} value={audit.filters.action} onchange={(value) => audit.setAction(value)} />
  <div class="search-field">
    <SearchInput
      id="obs-audit-search"
      label={ObservationAuditText.SEARCH_LABEL}
      placeholder={ObservationAuditText.SEARCH_PLACEHOLDER}
      maxlength={audit.maxSearch}
      clearLabel={ObservationAuditText.CLEAR_SEARCH}
      submitLabel={ObservationAuditText.SEARCH_SUBMIT}
      hideLabel={false}
      value={audit.searchInput}
      oninput={(value) => audit.setSearch(value)}
      onsubmit={() => audit.applySearch()}
      onclear={() => audit.clearSearch()}
    />
  </div>
  <div class="buttons">
    {#if audit.changed && audit.slice?.total !== 0}
      <Button label={ObservationAuditText.RESET} variant={ButtonVariant.GHOST} onclick={() => audit.reset()} />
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
