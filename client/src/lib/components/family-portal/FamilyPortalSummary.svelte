<script lang="ts">
  import { FamilyPortalText } from "#lib/constants/copy.ts";
  import type { GuardianPortalState } from "#lib/stores/guardian-portal.svelte.ts";
  import { portalSummary } from "#lib/utils/guardian-portal.ts";

  let { state }: { state: GuardianPortalState } = $props();

  const lines = $derived(state.portal ? portalSummary(state.portal) : []);
</script>

<dl class="summary">
  {#each lines as line (line.label)}
    <div><dt>{line.label}</dt><dd>{line.value}</dd></div>
  {/each}
</dl>
<p class="hint">{FamilyPortalText.READ_ONLY}</p>

<style lang="scss">
  .summary {
    @include iep-detail-list(14rem);
    max-width: 36rem;
  }

  dd {
    margin: 0;
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
