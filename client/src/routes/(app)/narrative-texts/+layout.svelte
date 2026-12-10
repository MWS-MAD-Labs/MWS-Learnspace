<script lang="ts">
  import type { Snippet } from "svelte";
  import { EmptyState, Page, PageHeader } from "#lib/components/ui/index.ts";
  import { ClassText, NarrativeTextsText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  let { children }: { children: Snippet } = $props();
</script>

<Page>
  <PageHeader title={NarrativeTextsText.TITLE} />
  {#if session.user && !session.user.permissions.includes(Permission.IEP_WRITE)}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={NarrativeTextsText.FORBIDDEN} />
  {:else}
    {@render children()}
  {/if}
</Page>

