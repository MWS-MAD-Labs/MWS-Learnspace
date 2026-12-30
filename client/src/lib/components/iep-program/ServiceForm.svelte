<script lang="ts">
  import { Switch, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepAdaptation } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { SwitchSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { daysLabel, isServiceFinished } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AmountInput from "./AmountInput.svelte";
  import DaysPicker from "./DaysPicker.svelte";
  import FoldRow from "./FoldRow.svelte";
  import RateInput from "./RateInput.svelte";
  import SupportList from "./SupportList.svelte";

  // One scheduled service of the list being edited; closed it shows its name and its days.
  type Props = { state: IepProgramState; service: IepProgramContent["SCHEDULE"]["services"][number]; index: number };

  let { state: program, service = $bindable(), index }: Props = $props();
  // Services as saved: it cannot be edited while this section is.
  const stated = $derived(program.program!.content.SERVICES);
  const id = (field: string) => `program-schedule-${field}-${index}`;
</script>

<FoldRow
  id="program-schedule-{index}"
  level={3}
  number={String(index + 1)}
  name={IepProgramFieldText.SERVICE}
  text={service.name}
  aside={daysLabel(service.days)}
  finished={isServiceFinished(service)}
  open={program.openService === index}
  removeLabel="{IepProgramText.REMOVE_SERVICE} {index + 1}"
  ontoggle={() => (program.openService = program.openService === index ? -1 : index)}
  onremove={() => program.dropService(index)}
>
  <TextInput id={id("name")} label={IepProgramFieldText.SERVICE_NAME} maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} showCount bind:value={service.name} />
  <div class="line two">
    <DaysPicker id={id("days")} days={service.days} onchange={(days) => (service.days = days)} />
    <fieldset class="support">
      <legend>{IepProgramFieldText.SUPPORT}</legend>
      <div class="switches">
        <div class="choice">
          <Switch id={id("modification")} label={IepProgramFieldText.MODIFICATION} checked={service.modification} size={SwitchSize.COMPACT} onchange={(checked) => (service.modification = checked)} />
          {#if service.modification}<SupportList id={id("modification-list")} kind={IepAdaptation.MODIFICATION} services={stated} />{/if}
        </div>
        <div class="choice">
          <Switch id={id("accommodation")} label={IepProgramFieldText.ACCOMMODATION} checked={service.accommodation} size={SwitchSize.COMPACT} onchange={(checked) => (service.accommodation = checked)} />
          {#if service.accommodation}<SupportList id={id("accommodation-list")} kind={IepAdaptation.ACCOMMODATION} services={stated} />{/if}
        </div>
      </div>
      <p class="hint">{IepProgramText.SUPPORT_HINT}</p>
    </fieldset>
  </div>
  <div class="line">
    <AmountInput id={id("duration")} label={IepProgramFieldText.DURATION} value={service.duration} timetable onchange={(value) => (service.duration = value)} />
    <RateInput id={id("frequency")} label={IepProgramFieldText.FREQUENCY} value={service.frequency} timetable onchange={(value) => (service.frequency = value)} />
    <TextInput id={id("location")} label={IepProgramFieldText.LOCATION} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={service.location} />
  </div>
  <Textarea id={id("focus")} label={IepProgramFieldText.FOCUS} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={service.focus} />
</FoldRow>

<style lang="scss">
  // The short fields beside each other, one under the other on a narrow screen.
  .line {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: var(--space-4);
    align-items: start;
  }

  .two {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
  }

  // The same three lines as the days beside it: the label, what is chosen, a word about it.
  .support {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: var(--space-1);
    padding: 0;
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .switches {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-6, var(--space-4));
    min-height: var(--control-height);
  }

  .choice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1) var(--space-2);
    font-size: var(--text-sm);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
