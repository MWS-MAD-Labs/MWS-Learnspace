<script lang="ts">
  import { Select, TextInput } from "#lib/components/ui/index.ts";
  import { IepAmountWord, IepDurationUnitLabel, IepProgramFieldText } from "#lib/constants/copy.ts";
  import { IepDurationUnit } from "#lib/constants/iep-program.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import { parseWhole } from "#lib/utils/iep-program.ts";
  import type { IepAmount } from "#lib/validation/iep-program.ts";

  // How long: a number, or a range, and what it is counted in. "10 to 30 minutes".
  type Props = { id: string; label: string; value: IepAmount | null; onchange: (value: IepAmount | null) => void };

  let { id, label, value, onchange }: Props = $props();

  const units = Object.values(IepDurationUnit).map((unit) => ({ value: unit, label: IepDurationUnitLabel[unit] }));
  const unit = $derived(value?.unit ?? IepDurationUnit.MINUTES);

  // Clearing the first number clears the whole; the rest waits for it.
  const setFrom = (text: string) => {
    const from = parseWhole(text);
    onchange(from === null ? null : { from, to: value?.to ?? null, unit });
  };
</script>

<fieldset class="amount">
  <legend>{label}</legend>
  <div class="line">
    <div class="number"><TextInput id="{id}-from" type={InputType.NUMBER} label={IepProgramFieldText.FROM} hideLabel min={1} value={value ? String(value.from) : ""} oninput={setFrom} /></div>
    <span class="word">{IepAmountWord.TO}</span>
    <div class="number"><TextInput id="{id}-to" type={InputType.NUMBER} label={IepProgramFieldText.UP_TO} hideLabel min={1} disabled={value === null} value={value?.to != null ? String(value.to) : ""} oninput={(text) => value && onchange({ ...value, to: parseWhole(text) })} /></div>
    <div class="unit"><Select id="{id}-unit" label={IepProgramFieldText.UNIT} hideLabel options={units} value={unit} disabled={value === null} onchange={(next) => value && onchange({ ...value, unit: next })} /></div>
  </div>
</fieldset>

<style lang="scss">
  .amount {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    margin-bottom: var(--space-1);
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .number {
    width: 4.75rem;
  }

  .unit {
    min-width: 8.5rem;
  }

  .word {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
