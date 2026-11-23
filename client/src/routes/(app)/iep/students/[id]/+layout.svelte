<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import IepStudentShell from "#lib/components/iep/IepStudentShell.svelte";

  let { children }: { children: Snippet } = $props();
</script>

<!-- Moving from one student to another keeps this layout, so the shell is made again for each student rather than left holding the first. -->
{#key page.params.id}
  <IepStudentShell {children} />
{/key}
