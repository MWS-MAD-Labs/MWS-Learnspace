<script lang="ts">
  import type { Snippet } from "svelte";
  import { SplitPane } from "#lib/components/ui/index.ts";

  // The page of a report and, beside it, the months or the students and the sections; above it on a narrow screen.
  let { side, children }: { side?: Snippet; children: Snippet } = $props();
</script>

<SplitPane panel={side} panelFirst>{@render children()}</SplitPane>
