<script lang="ts">
  import "@fontsource/nunito-sans/400.css";
  import "@fontsource/nunito-sans/600.css";
  import "@fontsource/nunito-sans/700.css";
  import "@fontsource/plus-jakarta-sans/600.css";
  import "@fontsource/plus-jakarta-sans/700.css";
  import "@fontsource/plus-jakarta-sans/800.css";
  import "../styles/global.scss";
  import type { Snippet } from "svelte";
  import { ConfirmDialog, Toaster } from "#lib/components/ui/index.ts";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}

<Toaster />
<ConfirmDialog />
