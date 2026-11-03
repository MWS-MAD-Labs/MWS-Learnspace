<script lang="ts">
  import type { Snippet } from "svelte";
  import SessionGate from "#lib/components/auth/SessionGate.svelte";
  import AppShell from "#lib/components/layout/AppShell.svelte";
  import { session } from "#lib/stores/session.svelte.ts";

  let { children }: { children: Snippet } = $props();
</script>

<SessionGate>
  {#if session.user}
    <AppShell user={session.user}>
      {@render children()}
    </AppShell>
  {/if}
</SessionGate>
