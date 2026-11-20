<script lang="ts">
  import { Button, Dialog, RadioGroup, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, CheckInText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssProgressMode, MtssSignal, MtssSkipReason, MtssWeeklyFocus } from "#lib/constants/mtss.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { MtssInterventionState } from "#lib/stores/mtss-intervention-detail.svelte.ts";
  import { SKIP_REASON_LABEL, WEEKLY_FOCUS_LABEL, checkInDateRange, lateNote } from "#lib/utils/mtss-check-in.ts";
  import { SIGNAL_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { state, today }: { state: MtssInterventionState; today: string } = $props();

  const form = $derived(state.form);
  const intervention = $derived(state.intervention);
  const errors = $derived(state.visibleErrors);
  const range = $derived(intervention ? checkInDateRange(intervention.started_on, today) : null);
  const late = $derived(intervention ? lateNote(intervention, today) : null);
  const quantitative = $derived(intervention?.goal.mode === MtssProgressMode.QUANTITATIVE);
  const results = [
    { value: "done", label: CheckInText.DONE },
    { value: "skipped", label: CheckInText.SKIPPED },
  ];
  const signals = Object.values(MtssSignal).map((signal) => ({ value: signal, label: SIGNAL_LABEL[signal] }));
  const focuses = Object.values(MtssWeeklyFocus).map((focus) => ({ value: focus, label: WEEKLY_FOCUS_LABEL[focus] }));
  const reasons = Object.values(MtssSkipReason).map((reason) => ({ value: reason, label: SKIP_REASON_LABEL[reason] }));
</script>

<Dialog id="check-in" title={state.editing ? CheckInText.TITLE_EDIT : CheckInText.TITLE_ADD} open={form !== null} onclose={() => state.close()}>
  {#if form && intervention && range}
    <form
      id="check-in-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        void state.save();
      }}
    >
      {#if !state.editing}
        <TextInput id="check-in-date" label={CheckInText.DATE} type={InputType.DATE} min={range.min} max={range.max} value={form.date} required error={errors.date} oninput={(value) => state.setDate(value)} />
      {#if late}
        <p class="late">{late}</p>
      {/if}
      {/if}
      <RadioGroup id="check-in-result" legend={CheckInText.RESULT} stacked required options={results} value={form.performed === null ? undefined : form.performed ? "done" : "skipped"} onchange={(value) => state.setPerformed(value === "done")} />
      {#if form.performed === true}
        {#if quantitative}
          <TextInput id="check-in-value" label="{CheckInText.VALUE} ({intervention.goal.unit})" type={InputType.NUMBER} min={0} max={LIMITS.MTSS_VALUE_MAX} value={form.value} required error={errors.value} oninput={(value) => state.setValue(value)} />
        {:else}
          <RadioGroup id="check-in-level" legend={CheckInText.LEVEL} stacked required options={signals} value={form.signal ?? undefined} onchange={(signal) => state.setSignal(signal)} />
        {/if}
        <RadioGroup id="check-in-focus" legend={CheckInText.FOCUS} stacked required options={focuses} value={form.weekly_focus ?? undefined} onchange={(focus) => state.setFocus(focus)} />
      {:else if form.performed === false}
        <RadioGroup id="check-in-reason" legend={CheckInText.REASON} stacked required options={reasons} value={form.skip_reason ?? undefined} onchange={(reason) => state.setReason(reason)} />
      {/if}
      <Textarea id="check-in-note" label={CheckInText.NOTE} maxlength={LIMITS.MTSS_CHECK_IN_NOTE_MAX} value={form.note} oninput={(value) => state.setNote(value)} />
      {#if state.refusal}
        <p class="refusal" role="alert">{state.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.close()} />
    <Button label={CheckInText.SAVE} type={ButtonType.SUBMIT} form="check-in-fields" loading={state.saving} disabled={!state.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .late {
    margin: calc(-1 * var(--space-2)) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
