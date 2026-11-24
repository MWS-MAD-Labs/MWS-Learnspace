<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, Switch, TextInput, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { amountLabel, daysLabel, emptyService, rateLabel } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AddRow from "./AddRow.svelte";
  import AmountInput from "./AmountInput.svelte";
  import DaysPicker from "./DaysPicker.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";
  import RateInput from "./RateInput.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.SCHEDULE);
  const draft = $derived(state.draft as IepProgramContent["SCHEDULE"]);
</script>

{#snippet view()}
  {#if saved.services.length === 0}<p class="muted">{IepProgramText.NOTHING_YET}</p>{/if}
  {#each saved.services as service, index (index)}
    <article class="service" aria-label={service.name}>
      <p class="sub">{service.name}</p>
      <dl class="read">
        {#if service.days.length > 0}<div><dt>{IepProgramFieldText.DAYS}</dt><dd>{daysLabel(service.days)}</dd></div>{/if}
        {#if service.modification}<div><dt>{IepProgramFieldText.MODIFICATION}</dt><dd>{IepProgramFieldText.AS_STATED}</dd></div>{/if}
        {#if service.accommodation}<div><dt>{IepProgramFieldText.ACCOMMODATION}</dt><dd>{IepProgramFieldText.AS_STATED}</dd></div>{/if}
        {#if service.duration}<div><dt>{IepProgramFieldText.DURATION}</dt><dd>{amountLabel(service.duration)}</dd></div>{/if}
        {#if service.frequency}<div><dt>{IepProgramFieldText.FREQUENCY}</dt><dd>{rateLabel(service.frequency)}</dd></div>{/if}
        {#if service.location}<div><dt>{IepProgramFieldText.LOCATION}</dt><dd>{service.location}</dd></div>{/if}
        {#if service.focus}<div><dt>{IepProgramFieldText.FOCUS}</dt><dd>{service.focus}</dd></div>{/if}
      </dl>
    </article>
  {/each}
{/snippet}

{#snippet edit()}
  <div class="stack">
    {#each draft.services as service, index (index)}
      <section class="service" aria-label="{IepProgramFieldText.SERVICE} {index + 1}">
        <div class="service-head">
          <h3>{IepProgramFieldText.SERVICE} {index + 1}</h3>
          <IconButton label="{IepProgramText.REMOVE_SERVICE} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.services.splice(index, 1)} />
        </div>
        <TextInput id="program-schedule-name-{index}" label={IepProgramFieldText.SERVICE} maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} showCount bind:value={service.name} />
        <DaysPicker id="program-schedule-days-{index}" days={service.days} onchange={(days) => (service.days = days)} />
        <div class="switches">
          <Switch id="program-schedule-modification-{index}" label={IepProgramFieldText.MODIFICATION} stateLabel={service.modification ? IepProgramFieldText.AS_STATED : undefined} checked={service.modification} onchange={(checked) => (service.modification = checked)} />
          <Switch id="program-schedule-accommodation-{index}" label={IepProgramFieldText.ACCOMMODATION} stateLabel={service.accommodation ? IepProgramFieldText.AS_STATED : undefined} checked={service.accommodation} onchange={(checked) => (service.accommodation = checked)} />
        </div>
        <AmountInput id="program-schedule-duration-{index}" label={IepProgramFieldText.DURATION} value={service.duration} timetable onchange={(value) => (service.duration = value)} />
        <RateInput id="program-schedule-frequency-{index}" label={IepProgramFieldText.FREQUENCY} value={service.frequency} timetable onchange={(value) => (service.frequency = value)} />
        <TextInput id="program-schedule-location-{index}" label={IepProgramFieldText.LOCATION} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={service.location} />
        <Textarea id="program-schedule-focus-{index}" label={IepProgramFieldText.FOCUS} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={service.focus} />
      </section>
    {/each}
    {#if draft.services.length < LIMITS.IEP_PROGRAM_SERVICES_MAX}
      <AddRow label={IepProgramText.ADD_SERVICE} onclick={() => draft.services.push(emptyService())} />
    {/if}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.SCHEDULE} {view} {edit} />

<style lang="scss">
  // One service after another, set apart by a line, not by boxes.
  .service {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);

    &:first-child {
      padding-top: 0;
      border-top: 0;
    }
  }

  .service-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .switches {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-6, var(--space-4));
  }
</style>
