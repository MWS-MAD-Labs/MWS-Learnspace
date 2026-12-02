<script lang="ts">
  import { goto } from "$app/navigation";
  import { session } from "#lib/stores/session.svelte.ts";
  import { narrativeTabs } from "#lib/utils/narrative-texts.ts";

  // The address of the menu opens the first section the person may use.
  $effect(() => {
    if (!session.user) return;
    const first = narrativeTabs(session.user.permissions)[0];
    if (first) void goto(first.href, { replaceState: true });
  });
</script>
