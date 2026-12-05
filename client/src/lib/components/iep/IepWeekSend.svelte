<script lang="ts">
  import { untrack } from "svelte";
  import { Badge, Button, EmptyState, ErrorState, InlineLoader, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWeekSendText } from "#lib/constants/copy.ts";
  import { iepEvidenceRoute } from "#lib/constants/routes.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { IepWeekSendState } from "#lib/stores/iep-week-send.svelte.ts";
  import { countOf, sendStatus } from "#lib/utils/iep-week-send.ts";

  // Where each student stands for the week, and the button that sends the ready ones to the coordinator.
  let { week }: { week: string } = $props();
  const send = new IepWeekSendState();
  const columns: readonly TableColumn[] = [
    { key: "student", label: IepWeekSendText.STUDENT },
    { key: "scored", label: IepWeekSendText.SCORED },
    { key: "written", label: IepWeekSendText.WRITTEN },
    { key: "notes", label: IepWeekSendText.NOTES },
    { key: "documents", label: IepWeekSendText.DOCUMENTS },
    { key: "status", label: IepWeekSendText.STATUS },
  ];
  $effect(() => {
    const current = week;
    untrack(() => void send.load(current));
  });
</script>

<section class="send" aria-label={IepWeekSendText.TITLE}>
  <div class="intro">
    <h2>{IepWeekSendText.TITLE}</h2>
    <p>{IepWeekSendText.HINT}</p>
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
          <a class="name" href={iepEvidenceRoute(row.student.id)}>{row.student.full_name}</a>
        {:else if column.key === "scored"}
          {countOf(row.scored, row.goals)}
        {:else if column.key === "written"}
          {countOf(row.written, row.goals)}
        {:else if column.key === "notes"}
          {row.notes_ready ? IepWeekSendText.YES : IepWeekSendText.NO}
        {:else if column.key === "documents"}
          {row.documents}
        {:else}
          {@const status = sendStatus(row)}
          <Badge label={status.label} tone={status.tone} />
        {/if}
      {/snippet}
    </Table>
    {#if send.refusal}<p class="problem" role="alert">{send.refusal}</p>{/if}
    <div class="actions"><Button label={IepWeekSendText.SEND} disabled={!send.canSend} loading={send.sending} onclick={() => void send.send()} /></div>
  {/if}
</section>

<style lang="scss">
  .send {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .intro {
    h2 {
      margin: 0 0 var(--space-1);
      font-family: var(--font-heading);
      font-size: var(--text-lg);
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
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
