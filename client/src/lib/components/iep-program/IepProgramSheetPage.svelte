<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import PrintDocument from "./print/PrintDocument.svelte";
  import PrintFacts from "#lib/components/iep/print/PrintFacts.svelte";
  import PrintSheetLayout from "#lib/components/iep/print/PrintSheetLayout.svelte";
  import PrintSwitcher from "#lib/components/iep/print/PrintSwitcher.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPrintText, IepProgramText } from "#lib/constants/copy.ts";
  import { iepProgramPrintRoute, iepProgramRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { PROGRAM_STATUS_LABEL, PROGRAM_STATUS_TONE } from "#lib/utils/iep-program.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";

  // The IEP of the semester laid out for A4: seen here as the sheet, printed or saved as a PDF from the print dialog. Beside the sheet: what it
  // is, what can be done with it, and the IEPs of the other semesters of the student, which open the sheet of that semester.
  // The student and the program are fixed for the page: another program is another page (the route keys it by the program).
  let { studentId, programId }: { studentId: string; programId: string | undefined } = $props();

  /* svelte-ignore state_referenced_locally */
  const state = new IepProgramState(studentId);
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
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.LOADING}
    <InlineLoader label={IepProgramText.LOADING} />
  {:else if state.status !== LoadStatus.OK}
    <ErrorState title={IepProgramText.FAILED} onretry={() => state.load(programId)} />
  {:else if !program}
    <EmptyState title={IepProgramText.EMPTY_TITLE} message={IepProgramText.EMPTY_READER} />
  {:else}
    <PrintSheetLayout>
      {#snippet facts()}
        <PrintFacts
          title={IepPrintText.ABOUT}
          facts={[
            { label: IepPrintText.SHEET_STATUS, badge: { label: PROGRAM_STATUS_LABEL[program.status], tone: PROGRAM_STATUS_TONE[program.status] } },
            { label: IepProgramText.SEMESTER, value: program.semester.name },
            { label: IepPrintText.PERIOD, value: `${program.semester.start_date} ${IepProgramText.DATE_TO} ${program.semester.end_date}` },
            ...(program.approved_by ? [{ label: IepProgramText.APPROVED_BY, value: program.approved_by }] : []),
          ]}
        />
      {/snippet}
      {#snippet sheet()}
        <PrintDocument {program} />
      {/snippet}
      {#snippet side()}
        <div class="actions" role="group" aria-label={IepPrintText.SHEET_ACTIONS}>
          <Button label={IepPrintText.PRINT} icon={Printer} variant={ButtonVariant.DEFAULT} onclick={() => window.print()} />
          <Button label={IepPrintText.BACK_PROGRAM} variant={ButtonVariant.OUTLINE} onclick={() => goto(iepProgramRoute(studentId))} />
        </div>
        {#if semesters.length > 1}
          <PrintSwitcher title={IepPrintText.SEMESTERS} entries={semesters} onpick={(id) => goto(`${iepProgramPrintRoute(studentId)}?program=${id}`)} />
        {/if}
      {/snippet}
    </PrintSheetLayout>
  {/if}
</section>

<style lang="scss">
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
