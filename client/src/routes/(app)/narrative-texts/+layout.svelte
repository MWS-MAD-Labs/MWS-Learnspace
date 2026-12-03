<script lang="ts">
  import type { Snippet } from "svelte";
  import { EmptyState, PageHeader } from "#lib/components/ui/index.ts";
  import { ClassText, NarrativeTextsText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  let { children }: { children: Snippet } = $props();
</script>

<section class="page">
  <PageHeader title={NarrativeTextsText.TITLE} />
  {#if session.user && !session.user.permissions.includes(Permission.IEP_WRITE)}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={NarrativeTextsText.FORBIDDEN} />
  {:else}
    {@render children()}
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
