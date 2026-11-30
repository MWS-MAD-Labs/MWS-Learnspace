<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { midReportSheetPdfPath, midReportSheetPreviewPath } from "#lib/constants/api.ts";
  import { MidSheetText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { MidSheetState } from "#lib/stores/mid-sheet.svelte.ts";
  import { downloadFromUrl } from "#lib/utils/download.ts";

  // The report of a student for the Mid Semester as the PDF it will be: shown here first, kept with Download.
  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const semesterId = $derived(page.url.searchParams.get("semester") ?? "");
  const loaded = $derived(new MidSheetState(classId, semesterId, studentId));
  let frame = $state<HTMLIFrameElement | null>(null);

  $effect(() => {
    const current = loaded;
    if (semesterId) untrack(() => void current.load());
  });
</script>

<svelte:head>
  <title>{MidSheetText.TITLE}</title>
</svelte:head>

<section class="screen">
  {#if loaded.status === LoadStatus.OK && loaded.student}
    <header class="head">
      <h2>{loaded.student.student.full_name}</h2>
      <span class="state">{loaded.student.semester.name} · {STATUS_LABEL[loaded.student.status]}</span>
      <div class="actions" role="group" aria-label={MidSheetText.ACTIONS}>
        <Button label={MidSheetText.PRINT} icon={Printer} onclick={() => frame?.contentWindow?.print()} />
        <Button label={MidSheetText.DOWNLOAD} variant={ButtonVariant.OUTLINE} onclick={() => downloadFromUrl(midReportSheetPdfPath(classId, semesterId, studentId))} />
        <Button label={MidSheetText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => goto(classMidReportStudentRoute(classId, studentId, semesterId))} />
      </div>
    </header>
    <iframe bind:this={frame} class="frame" title={MidSheetText.FRAME} src={midReportSheetPreviewPath(classId, semesterId, studentId)}></iframe>
  {:else if loaded.status === LoadStatus.FORBIDDEN || loaded.status === LoadStatus.NOT_FOUND}
    <EmptyState title={MidSheetText.FAILED} />
  {:else if loaded.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={MidSheetText.FAILED} onretry={() => loaded.load()} />
  {:else}
    <InlineLoader label={MidSheetText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);

    h2 {
      margin: 0;
      font-size: var(--text-lg);
    }
  }

  .state {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    gap: var(--space-2);
    margin-left: auto;
  }

  .frame {
    width: 100%;
    height: calc(100vh - 12rem);
    min-height: 28rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }
</style>
