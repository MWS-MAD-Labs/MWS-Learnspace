<script lang="ts">
  import { Select, TextInput } from "#lib/components/ui/index.ts";
  import { IepAmountWord, IepFrequencyPeriodLabel, IepProgramFieldText } from "#lib/constants/copy.ts";
  import { IepByTimetable, IepFrequencyPeriod } from "#lib/constants/iep-program.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import TimetableChoice from "./TimetableChoice.svelte";
  import { parseWhole, rangeError } from "#lib/utils/iep-program.ts";
  import type { IepRate } from "#lib/validation/iep-program.ts";

  // How often: how many times, or between how many, every how many days, weeks or months. "2 to 3 times per week". Where the timetable of the
  // school says it, that is a choice.
  type Props = { id: string; label: string; value: IepRate | IepByTimetable | null; timetable?: boolean; onchange: (value: IepRate | IepByTimetable | null) => void };

  let { id, label, value, timetable = false, onchange }: Props = $props();

  const periods = Object.values(IepFrequencyPeriod).map((period) => ({ value: period, label: IepFrequencyPeriodLabel[period] }));
  const asTimetable = $derived(value === IepByTimetable.TIMETABLE);
  const rate = $derived(value !== null && value !== IepByTimetable.TIMETABLE ? value : null);
  const per = $derived(rate?.per ?? IepFrequencyPeriod.WEEK);

  const setFrom = (text: string) => {
    const times = parseWhole(text);
    onchange(times === null ? null : { times_from: times, times_to: rate?.times_to ?? null, every: rate?.every ?? 1, per });
  };
</script>

<fieldset class="rate">
  <legend>{label}</legend>
  <div class="line">
    <div class="number"><TextInput id="{id}-from" type={InputType.NUMBER} label={IepProgramFieldText.TIMES} hideLabel min={1} disabled={asTimetable} value={rate ? String(rate.times_from) : ""} oninput={setFrom} /></div>
    <span class="word">{IepAmountWord.TO}</span>
    <div class="number to"><TextInput id="{id}-to" type={InputType.NUMBER} label={IepProgramFieldText.UP_TO} hideLabel min={rate?.times_from ?? 1} disabled={rate === null} error={rangeError(rate?.times_from, rate?.times_to)} value={rate?.times_to != null ? String(rate.times_to) : ""} oninput={(text) => rate && onchange({ ...rate, times_to: parseWhole(text) })} /></div>
    <span class="word">{IepAmountWord.TIMES} {IepAmountWord.PER}</span>
    <div class="number"><TextInput id="{id}-every" type={InputType.NUMBER} label={IepProgramFieldText.EVERY} hideLabel min={1} disabled={rate === null} value={rate ? String(rate.every) : ""} oninput={(text) => rate && onchange({ ...rate, every: parseWhole(text) ?? 1 })} /></div>
    <div class="unit"><Select id="{id}-per" label={IepProgramFieldText.PERIOD} hideLabel options={periods} value={per} disabled={rate === null} onchange={(next) => rate && onchange({ ...rate, per: next })} /></div>
  </div>
  {#if timetable}
    <TimetableChoice id="{id}-timetable" checked={asTimetable} onchange={(checked) => onchange(checked ? IepByTimetable.TIMETABLE : null)} />
  {/if}
</fieldset>

<style lang="scss">
  .rate {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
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
    font-weight: 500;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  // Room for the words about the range when they come.
  .line:has(:global([aria-invalid="true"])) {
    padding-bottom: var(--space-4);
  }

  .number {
    width: 4.75rem;
  }

  // The words about the range lie under the box on one line, so the row does not move when they come.
  .to {
    position: relative;

    :global([id$="-error"]) {
      position: absolute;
      top: 100%;
      left: 0;
      white-space: nowrap;
    }
  }

  .unit {
    min-width: 8.5rem;
  }

  .word {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

</style>
