<script lang="ts">
  import { Select, TextInput } from "#lib/components/ui/index.ts";
  import { IepAmountWord, IepDurationUnitLabel, IepProgramFieldText } from "#lib/constants/copy.ts";
  import { IepByTimetable, IepDurationUnit } from "#lib/constants/iep-program.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import TimetableChoice from "./TimetableChoice.svelte";
  import { parseWhole, rangeError } from "#lib/utils/iep-program.ts";
  import type { IepAmount } from "#lib/validation/iep-program.ts";

  // How long: a number, or a range, and what it is counted in. "10 to 30 minutes". Where the timetable of the school says it, that is a choice.
  type Props = { id: string; label: string; value: IepAmount | IepByTimetable | null; timetable?: boolean; onchange: (value: IepAmount | IepByTimetable | null) => void };

  let { id, label, value, timetable = false, onchange }: Props = $props();

  const units = Object.values(IepDurationUnit).map((unit) => ({ value: unit, label: IepDurationUnitLabel[unit] }));
  const asTimetable = $derived(value === IepByTimetable.TIMETABLE);
  const amount = $derived(value !== null && value !== IepByTimetable.TIMETABLE ? value : null);
  const unit = $derived(amount?.unit ?? IepDurationUnit.MINUTES);

  // Clearing the first number clears the whole; the rest waits for it.
  const setFrom = (text: string) => {
    const from = parseWhole(text);
    onchange(from === null ? null : { from, to: amount?.to ?? null, unit });
  };
</script>

<fieldset class="amount">
  <legend>{label}</legend>
  {#if asTimetable}
    <!-- Said by the switch under it, so not twice to a screen reader. -->
    <p class="line said" aria-hidden="true">{IepProgramFieldText.AS_TIMETABLE}</p>
  {:else}
    <div class="line">
      <div class="number"><TextInput id="{id}-from" type={InputType.NUMBER} label={IepProgramFieldText.FROM} hideLabel min={1} value={amount ? String(amount.from) : ""} oninput={setFrom} /></div>
      <span class="word">{IepAmountWord.TO}</span>
      <div class="number"><TextInput id="{id}-to" type={InputType.NUMBER} label={IepProgramFieldText.UP_TO} hideLabel min={amount?.from ?? 1} disabled={amount === null} error={rangeError(amount?.from, amount?.to)} value={amount?.to != null ? String(amount.to) : ""} oninput={(text) => amount && onchange({ ...amount, to: parseWhole(text) })} /></div>
      <div class="unit"><Select id="{id}-unit" label={IepProgramFieldText.UNIT} hideLabel options={units} value={unit} disabled={amount === null} onchange={(next) => amount && onchange({ ...amount, unit: next })} /></div>
    </div>
  {/if}
  {#if timetable}
    <TimetableChoice id="{id}-timetable" checked={asTimetable} onchange={(checked) => onchange(checked ? IepByTimetable.TIMETABLE : null)} />
  {/if}
</fieldset>

<style lang="scss">
  .amount {
    display: flex;
    flex-direction: column;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  // The same label as the other fields have.
  .line + :global(*) {
    margin-top: var(--space-2);
  }

  legend {
    padding: 0;
    margin-bottom: var(--space-2);
    line-height: 1;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .line {
    @include joined-field;
  }
</style>
