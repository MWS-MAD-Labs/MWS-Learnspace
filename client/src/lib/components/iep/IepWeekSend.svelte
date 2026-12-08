<script lang="ts">
  import { untrack } from "svelte";
  import ActionsMenu from "#lib/components/ui/ActionsMenu.svelte";
  import { Badge, Button, EmptyState, ErrorState, InlineLoader, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWeekSendText } from "#lib/constants/copy.ts";
  import { iepWeeklyWeekRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, ButtonSize, ButtonVariant, type TableColumn } from "#lib/constants/ui.ts";
  import { IepWeekSendState } from "#lib/stores/iep-week-send.svelte.ts";
  import { countOf, hasRevisionNotes, sendStatus } from "#lib/utils/iep-week-send.ts";
  import ClampedText from "./ClampedText.svelte";
  import type { IepWeekSendRow } from "#lib/validation/iep.ts";
  import IepWeekPhotosDialog from "./IepWeekPhotosDialog.svelte";
  import IepWeekReviewDialog from "./IepWeekReviewDialog.svelte";

  // Where each student stands for the week, and the button that sends the ready ones to the coordinator.
  let { week, review = false, refresh = 0 }: { week: string; review?: boolean; refresh?: number } = $props();
  const send = new IepWeekSendState(untrack(() => review));
  let photoRow = $state<IepWeekSendRow | null>(null);
  const closePhotos = () => (photoRow = null);
  const base: readonly TableColumn[] = [
    { key: "student", label: IepWeekSendText.STUDENT },
    { key: "scored", label: IepWeekSendText.SCORED },
    { key: "written", label: IepWeekSendText.WRITTEN },
    { key: "notes", label: IepWeekSendText.NOTES },
    { key: "documents", label: IepWeekSendText.DOCUMENTS },
    { key: "status", label: IepWeekSendText.STATUS },
  ];
  const columns = $derived<readonly TableColumn[]>([
    ...base,
    ...(hasRevisionNotes(send.rows) ? [{ key: "revision", label: IepWeekSendText.REVISION }] : []),
    ...(review ? [{ key: "actions", label: "" }] : []),
  ]);
  $effect(() => {
    const current = week;
    void refresh;
    untrack(() => void send.load(current));
  });
</script>

<section class="send" aria-label={IepWeekSendText.TITLE}>
  <div class="head">
    <h2>{IepWeekSendText.TITLE}</h2>
    {#if review}<Button label={IepWeekSendText.APPROVE_ALL} size={ButtonSize.COMPACT} disabled={!send.canApproveAll} loading={send.deciding} onclick={() => void send.approve(send.waiting)} />{/if}
  </div>
  {#if send.status === LoadStatus.LOADING}
    <InlineLoader label={IepWeekSendText.LOADING} />
  {:else if send.status !== LoadStatus.OK}
    <ErrorState title={IepWeekSendText.FAILED} onretry={() => void send.load(week)} />
  {:else if send.rows.length === 0}
    <EmptyState title={IepWeekSendText.NONE} />
  {:else}
    <Table {columns} rows={send.rows} rowKey={(row) => row.plan_id} caption={IepWeekSendText.CAPTION}>
      {#snippet cell(row, column)}
        {#if column.key === "student"}
          <a class="name" href={iepWeeklyWeekRoute(row.student.id, week)}>{row.student.full_name}</a>
        {:else if column.key === "scored"}
          {countOf(row.scored, row.goals)}
        {:else if column.key === "written"}
          {countOf(row.written, row.goals)}
        {:else if column.key === "notes"}
          {row.notes_ready ? IepWeekSendText.YES : IepWeekSendText.NO}
        {:else if column.key === "documents"}
          {#if row.documents === 0}
            <Badge label={IepWeekSendText.MISSING} tone={BadgeTone.WARNING} dot={false} />
          {:else}
            <Button label={String(row.documents)} ariaLabel="{IepWeekSendText.PHOTOS_OPEN} {row.student.full_name}" variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => (photoRow = row)} />
          {/if}
        {:else if column.key === "revision"}
          {#if row.review_note}<ClampedText text={row.review_note} lines={2} />{/if}
        {:else if column.key === "actions"}
          <ActionsMenu
            id="week-review-{row.plan_id}"
            label="{IepWeekSendText.ACTIONS}: {row.student.full_name}"
            items={[
              { label: IepWeekSendText.APPROVE, disabled: row.review_status !== "IN_REVIEW" || send.deciding, action: () => void send.approve([row]) },
              { label: IepWeekSendText.REQUEST_REVISION, disabled: row.review_status !== "IN_REVIEW" || send.deciding, action: () => send.openRevise(row) },
            ]}
          />
        {:else}
          {@const status = sendStatus(row)}
          <Badge label={status.label} tone={status.tone} />
        {/if}
      {/snippet}
    </Table>
    {#if send.refusal}<p class="problem" role="alert">{send.refusal}</p>{/if}
    {#if !review}<div class="actions"><Button label={send.rows.some((row) => row.last_week) ? IepWeekSendText.SEND_MONTH : IepWeekSendText.SEND} variant={ButtonVariant.LINK} disabled={!send.canSend} loading={send.sending} onclick={() => void send.send()} /></div>{/if}
  {/if}
</section>
{#if review}<IepWeekReviewDialog {send} />{/if}
<IepWeekPhotosDialog row={photoRow} {week} onclose={closePhotos} />

<style lang="scss">
  .send {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  .name {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
  }
</style>
