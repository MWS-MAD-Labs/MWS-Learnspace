<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepMonthDocument from "#lib/components/iep/IepMonthDocument.svelte";
  import { InlineLoader } from "#lib/components/ui/index.ts";
  import { IepText } from "#lib/constants/copy.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";

  // The month looked at as a document: the month of the plan that is open, which the card of months beside the page changes.
  const studentId = page.params.id ?? "";
  const student = useIepStudent();
  const month = $derived(student.design?.plan?.month ?? null);

  onMount(() => {
    void student.refreshIfStale();
  });
</script>

{#if student.switching || month === null}
  <InlineLoader label={IepText.LOADING} />
{:else}
  {#key month}
    <IepMonthDocument {studentId} {month} />
  {/key}
{/if}
