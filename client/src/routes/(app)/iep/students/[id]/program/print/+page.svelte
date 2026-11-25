<script lang="ts">
  import { page } from "$app/state";
  import IepProgramSheetPage from "#lib/components/iep-program/IepProgramSheetPage.svelte";
</script>

<!-- The page is made again for each program, so moving to another semester shows the IEP of that semester. -->
{#key page.url.searchParams.get("program")}
  <IepProgramSheetPage studentId={page.params.id ?? ""} programId={page.url.searchParams.get("program") ?? undefined} />
{/key}
