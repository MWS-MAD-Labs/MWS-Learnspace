<script lang="ts">
  import { Badge, Button, Card, Dialog, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, MtssDecisionCopy } from "#lib/constants/copy.ts";
  import { InputType, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssDecisionStatus, MtssDecisionType } from "#lib/constants/mtss.ts";
  import type { MtssCaseState } from "#lib/stores/mtss-case.svelte.ts";
  import type { MtssDecisionsState } from "#lib/stores/mtss-decisions.svelte.ts";
  import { DECISION_LABEL, DECISION_STATUS_LABEL, DECISION_STATUS_TONE, dayLabel, decisionEffect, earliestReview, latestReview } from "#lib/utils/mtss.ts";

  let { mtss, decisions, today }: { mtss: MtssCaseState; decisions: MtssDecisionsState; today: string } = $props();

  const item = $derived(mtss.item);
  const form = $derived(decisions.form);
  const errors = $derived(decisions.touched ? decisions.errors : {});
  const waiting = $derived(decisions.items.find((entry) => entry.status === MtssDecisionStatus.PROPOSED) ?? null);
  const past = $derived(decisions.items.filter((entry) => entry.status !== MtssDecisionStatus.PROPOSED));
</script>

{#if item}
  <Card>
    {#snippet header()}
      <div class="head">
        <h2>{MtssDecisionCopy.SECTION_TITLE}</h2>
        {#if item.can_propose}
          <Button label={MtssDecisionCopy.PROPOSE} variant={ButtonVariant.OUTLINE} onclick={() => decisions.openPropose()} />
        {/if}
      </div>
    {/snippet}

    {#if waiting}
      <section class="waiting" aria-label={MtssDecisionCopy.WAITING}>
        <div class="line">
          <strong>{DECISION_LABEL[waiting.type]}</strong>
          <Badge label={DECISION_STATUS_LABEL[waiting.status]} tone={DECISION_STATUS_TONE[waiting.status]} />
        </div>
        <p class="effect">{decisionEffect(waiting.type, waiting.from_tier)}</p>
        <p class="text">{waiting.rationale}</p>
        {#if waiting.next_review_at}
          <p class="muted">{MtssDecisionCopy.REVIEW_ON}: {dayLabel(waiting.next_review_at)}</p>
        {/if}
        {#if waiting.closure_reason}
          <p class="muted">{MtssDecisionCopy.CLOSURE_LABEL}: {waiting.closure_reason}</p>
        {/if}
        <p class="muted">{MtssDecisionCopy.PROPOSED_BY}: {waiting.proposed_by.name}, {dayLabel(waiting.proposed_at)}</p>
        {#if waiting.can_decide || waiting.can_withdraw}
          <div class="actions">
            {#if waiting.can_decide}
              <Button label={MtssDecisionCopy.APPROVE} loading={decisions.busy === waiting.id} disabled={decisions.busy !== null} onclick={() => decisions.approve(waiting)} />
              <Button label={MtssDecisionCopy.REJECT} variant={ButtonVariant.OUTLINE} disabled={decisions.busy !== null} onclick={() => decisions.openRefuse(waiting)} />
            {/if}
            {#if waiting.can_withdraw}
              <Button label={MtssDecisionCopy.WITHDRAW} variant={ButtonVariant.OUTLINE} loading={decisions.busy === waiting.id} disabled={decisions.busy !== null} onclick={() => decisions.withdraw(waiting)} />
            {/if}
          </div>
        {:else}
          <p class="muted">{MtssDecisionCopy.WAITING}</p>
        {/if}
      </section>
    {/if}

    {#if past.length > 0}
      <ul class="history">
        {#each past as entry (entry.id)}
          <li>
            <div class="line">
              <strong>{DECISION_LABEL[entry.type]}</strong>
              <Badge label={DECISION_STATUS_LABEL[entry.status]} tone={DECISION_STATUS_TONE[entry.status]} />
              <span class="muted">{dayLabel(entry.proposed_at)}</span>
            </div>
            <p class="text">{entry.rationale}</p>
            {#if entry.decision_note}
              <p class="muted">{entry.decision_note}</p>
            {/if}
            <p class="muted">
              {MtssDecisionCopy.PROPOSED_BY}: {entry.proposed_by.name}{#if entry.decided_by}. {MtssDecisionCopy.DECIDED_BY}: {entry.decided_by.name}{/if}
            </p>
          </li>
        {/each}
      </ul>
    {:else if !waiting}
      <p class="muted">{MtssDecisionCopy.NONE}</p>
    {/if}
  </Card>

  <Dialog id="mtss-decision-propose" title={MtssDecisionCopy.PROPOSE_TITLE} open={form !== null} onclose={() => decisions.closePropose()}>
    {#if form}
      <form
        id="mtss-decision-fields"
        class="fields"
        onsubmit={(event) => {
          event.preventDefault();
          decisions.send();
        }}
      >
        {#if decisions.options.length === 0}
          <p class="muted">{MtssDecisionCopy.NO_TYPE_FITS}</p>
        {:else}
          <Select
            id="mtss-decision-type"
            label={MtssDecisionCopy.TYPE_LABEL}
            placeholder={MtssDecisionCopy.TYPE_PLACEHOLDER}
            options={decisions.options}
            value={form.type === "" ? undefined : form.type}
            error={errors.type}
            onchange={(value) => decisions.setType(value)}
          />
        {/if}
        {#if form.type !== ""}
          <p class="effect">{decisionEffect(form.type, item.tier)}</p>
        {/if}
        <Textarea id="mtss-decision-why" label={MtssDecisionCopy.RATIONALE_LABEL} value={form.rationale} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} error={errors.rationale} oninput={(value) => decisions.set("rationale", value)} />
        {#if form.type === MtssDecisionType.CLOSE}
          <TextInput id="mtss-decision-closure" label={MtssDecisionCopy.CLOSURE_LABEL} value={form.closure} maxlength={LIMITS.MTSS_REASON_MAX} showCount error={errors.closure} oninput={(value) => decisions.set("closure", value)} />
        {:else if form.type !== ""}
          <TextInput id="mtss-decision-review" label={MtssDecisionCopy.REVIEW_LABEL} type={InputType.DATE} min={earliestReview(today)} max={latestReview(today)} value={form.review} error={errors.review} oninput={(value) => decisions.set("review", value)} />
        {/if}
        {#if decisions.refusal}
          <p class="refusal" role="alert">{decisions.refusal}</p>
        {/if}
      </form>
    {/if}
    {#snippet footer()}
      <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => decisions.closePropose()} />
      <Button label={MtssDecisionCopy.SEND} type={ButtonType.SUBMIT} form="mtss-decision-fields" loading={decisions.saving} disabled={!decisions.canSend} />
    {/snippet}
  </Dialog>

  <Dialog id="mtss-decision-refuse" title={MtssDecisionCopy.REJECT_TITLE} open={decisions.refusing !== null} onclose={() => decisions.closeRefuse()}>
    <div class="fields">
      {#if decisions.refusing}
        <p class="effect">{DECISION_LABEL[decisions.refusing.type]}: {item.student.full_name}</p>
      {/if}
      <Textarea id="mtss-decision-note" label={MtssDecisionCopy.NOTE_LABEL} value={decisions.note} maxlength={LIMITS.MTSS_REASON_MAX} error={decisions.noteError} oninput={(value) => decisions.setNote(value)} />
      {#if decisions.refusal}
        <p class="refusal" role="alert">{decisions.refusal}</p>
      {/if}
    </div>
    {#snippet footer()}
      <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => decisions.closeRefuse()} />
      <Button label={MtssDecisionCopy.REJECT} loading={decisions.saving} disabled={!decisions.canRefuse} onclick={() => decisions.refuse()} />
    {/snippet}
  </Dialog>
{/if}

<style lang="scss">
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  .waiting {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .history {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: var(--space-4) 0 0;
    padding: 0;
    list-style: none;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .effect {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .text {
    margin: 0;
    white-space: pre-wrap;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
