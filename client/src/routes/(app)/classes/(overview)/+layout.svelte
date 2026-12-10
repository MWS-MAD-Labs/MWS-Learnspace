  <script lang="ts">
  import type { Snippet } from "svelte";
  import { Page, PageHeader } from "#lib/components/ui/index.ts";
  import { ClassText } from "#lib/constants/copy.ts";

  let { children }: { children: Snippet } = $props();
</script>

<Page>
  <PageHeader title={ClassText.TITLE} />
  {@render children()}
</Page>

