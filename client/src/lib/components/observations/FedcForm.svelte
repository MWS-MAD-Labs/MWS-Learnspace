<script lang="ts">
  import { Badge, Button, RadioGroup, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { FedcFormText } from "#lib/constants/copy.ts";
  import { FEDC_RATINGS } from "#lib/constants/observation.ts";
  import { BadgeTone, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { FedcFormState } from "#lib/stores/fedc-form.svelte.ts";
  import { progressTone, RATING_LABEL } from "#lib/utils/observation.ts";

  let { form }: { form: FedcFormState } = $props();

  const options = FEDC_RATINGS.map((rating) => ({ value: rating, label: RATING_LABEL[rating] }));
  const detail = $derived(form.detail!);
  const scoreOf = (milestoneId: number) => form.result?.milestone_scores[String(milestoneId)];
</script>

<div class="form">
  <div class="meta">
    <TextInput
      id="fedc-date"
      label={FedcFormText.DATE_LABEL}
      type={InputType.DATE}
      max={form.today}
      value={form.date}
      disabled={!form.editable}
      error={form.dateError}
      oninput={(value) => form.setDate(value)}
    />
    <div class="progress" aria-live="polite"><Badge label="{form.answered}/{form.total} {FedcFormText.PROGRESS}" tone={progressTone(form.answered, form.total)} /></div>
  </div>

  {#each detail.definition.body.milestones as milestone (milestone.id)}
    <section class="milestone" aria-labelledby="milestone-{milestone.id}">
        <h2 id="milestone-{milestone.id}" class="milestone-title">{milestone.title}</h2>
        {#if scoreOf(milestone.id) !== undefined}
          <p class="score"><Badge label="{FedcFormText.SCORE}: {scoreOf(milestone.id)}" tone={BadgeTone.PRIMARY} /></p>
        {/if}
        <ol class="items">
          {#each milestone.items as item (item.id)}
            <li class="item">
              <p class="question"><span class="number">{item.number}</span> {item.text}</p>
              <RadioGroup
                id="item-{item.id}"
                legend="{item.number} {item.text}"
                {options}
                value={form.ratings[item.id]}
                disabled={!form.editable}
                onchange={(rating) => form.rate(item.id, rating)}
              />
            </li>
          {/each}
        </ol>
    </section>
  {/each}

  <Textarea
    id="fedc-notes"
    label={FedcFormText.NOTES_LABEL}
    maxlength={form.maxNotes}
    value={form.notes}
    disabled={!form.editable}
    oninput={(value) => form.setNotes(value)}
  />

  {#if form.result}
    <p class="total">{FedcFormText.TOTAL}: {form.result.total_score}/{form.result.max_score}</p>
  {/if}

  {#if form.refusal}
    <p class="refusal" role="alert">{form.refusal}</p>
  {/if}
  {#if form.conflict}
    <p class="refusal" role="alert">{FedcFormText.CONFLICT}</p>
    <div class="actions"><Button label={FedcFormText.RELOAD} variant={ButtonVariant.OUTLINE} onclick={() => form.reload()} /></div>
  {/if}

  {#if form.editable}
    <div class="actions">
      <Button label={FedcFormText.SAVE_DRAFT} variant={ButtonVariant.OUTLINE} loading={form.saving} disabled={!form.canSaveDraft} onclick={() => form.saveDraft()} />
      <Button label={FedcFormText.COMPLETE} loading={form.saving} disabled={!form.canSave} onclick={() => form.complete()} />
    </div>
  {/if}
</div>

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .progress {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .milestone {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .milestone-title {
    margin: 0;
    font-size: var(--text-lg);
  }

  .score {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .items {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .item {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .question {
    margin: 0;
    font-size: var(--text-sm);
  }

  .number {
    color: var(--color-text-muted);
    font-weight: 600;
  }

  .total {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-3);
  }
</style>
