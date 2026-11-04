  <script lang="ts">
  import type { Snippet } from "svelte";
  import { PageHeader } from "#lib/components/ui/index.ts";
  import { ClassText } from "#lib/constants/copy.ts";

  let { children }: { children: Snippet } = $props();
</script>

<section class="page">
  <PageHeader title={ClassText.TITLE} />
  {@render children()}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
