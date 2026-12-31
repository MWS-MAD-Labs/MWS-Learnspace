<script lang="ts">
  import { Download } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import PrintDocument from "./print/PrintDocument.svelte";
  import PrintSwitcher from "#lib/components/iep/print/PrintSwitcher.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { iepProgramPdfPath } from "#lib/constants/api.ts";
  import { GuardianPrintText, IepDeliveryText, IepPrintText, IepProgramText } from "#lib/constants/copy.ts";
  import { iepPlanIepRoute, iepProgramViewRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { PROGRAM_STATUS_LABEL, PROGRAM_STATUS_TONE } from "#lib/utils/iep-program.ts";
  import { downloadFromUrl } from "#lib/utils/download.ts";

  // The IEP of the semester as the guardians read it, the same for the staff and the family; saved as a PDF from the server. Above the sheet: Back,
  // Download PDF, and the IEPs of the other semesters of the student, which open the sheet of that semester.
  // The student and the program are fixed for the page: another program is another page (the route keys it by the program).
  let { studentId, programId }: { studentId: string; programId: string | undefined } = $props();

  /* svelte-ignore state_referenced_locally */
  const state = new IepProgramState(studentId, true);
  const program = $derived(state.program);
  const semesters = $derived(
    (state.list?.items ?? []).map((item) => ({ id: item.id, label: item.semester.name, detail: `${item.semester.start_date} ${IepProgramText.DATE_TO} ${item.semester.end_date}`, badge: { label: PROGRAM_STATUS_LABEL[item.status], tone: PROGRAM_STATUS_TONE[item.status] }, active: item.id === program?.id })),
  );

  onMount(() => {
    void state.load(programId);
  });
</script>

<svelte:head>
  <title>{IepPrintText.TITLE}</title>
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.LOADING}
    <InlineLoader label={IepProgramText.LOADING} />
  {:else if state.status !== LoadStatus.OK}
    <ErrorState title={IepProgramText.FAILED} onretry={() => state.load(programId)} />
  {:else if !program}
    <EmptyState title={IepProgramText.EMPTY_TITLE} message={IepProgramText.EMPTY_READER} />
  {:else}
    <p class="note" role="status">{IepDeliveryText.PREVIEW_NOTE}</p>
    <div class="download">
      <Button label={IepPrintText.BACK_PROGRAM} variant={ButtonVariant.OUTLINE} onclick={() => goto(iepPlanIepRoute(studentId))} />
      <Button label={GuardianPrintText.DOWNLOAD_PDF} icon={Download} onclick={() => downloadFromUrl(iepProgramPdfPath(program.id))} />
    </div>
    {#if semesters.length > 1}
      <PrintSwitcher title={IepPrintText.SEMESTERS} entries={semesters} onpick={(id) => goto(`${iepProgramViewRoute(studentId)}?program=${id}`)} />
    {/if}
    <PrintDocument {program} screen />
  {/if}
</section>

<style lang="scss">
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .download {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
