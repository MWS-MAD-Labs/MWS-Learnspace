<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, TextInput, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { emptyService } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AddRow from "./AddRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.SCHEDULE);
  const draft = $derived(state.draft as IepProgramContent["SCHEDULE"]);
</script>

{#snippet view()}
  {#if saved.services.length === 0}<p class="muted">{IepProgramText.NOTHING_YET}</p>{/if}
  {#each saved.services as service, index (index)}
    <div class="stack">
      <p class="sub">{service.name}</p>
      <dl class="read">
        <div><dt>{IepProgramFieldText.TIME}</dt><dd>{service.time}</dd></div>
        <div><dt>{IepProgramFieldText.DURATION}</dt><dd>{service.duration}</dd></div>
        <div><dt>{IepProgramFieldText.FREQUENCY}</dt><dd>{service.frequency}</dd></div>
        <div><dt>{IepProgramFieldText.LOCATION}</dt><dd>{service.location}</dd></div>
        <div><dt>{IepProgramFieldText.FOCUS}</dt><dd>{service.focus}</dd></div>
      </dl>
    </div>
  {/each}
{/snippet}

{#snippet edit()}
  <div class="stack">
    <ul class="rows">
      {#each draft.services as service, index (index)}
        <li class="row">
          <TextInput id="program-schedule-name-{index}" label={IepProgramFieldText.SERVICE} maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} showCount bind:value={service.name} />
          <div class="pair">
            <TextInput id="program-schedule-time-{index}" label={IepProgramFieldText.TIME} maxlength={LIMITS.IEP_PROGRAM_SHORT_MAX} showCount bind:value={service.time} />
            <TextInput id="program-schedule-duration-{index}" label={IepProgramFieldText.DURATION} maxlength={LIMITS.IEP_PROGRAM_SHORT_MAX} showCount bind:value={service.duration} />
            <TextInput id="program-schedule-frequency-{index}" label={IepProgramFieldText.FREQUENCY} maxlength={LIMITS.IEP_PROGRAM_SHORT_MAX} showCount bind:value={service.frequency} />
          </div>
          <TextInput id="program-schedule-location-{index}" label={IepProgramFieldText.LOCATION} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={service.location} />
          <Textarea id="program-schedule-focus-{index}" label={IepProgramFieldText.FOCUS} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={service.focus} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.services.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if draft.services.length < LIMITS.IEP_PROGRAM_SERVICES_MAX}
      <AddRow label={IepProgramText.ADD} onclick={() => draft.services.push(emptyService())} />
    {/if}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.SCHEDULE} {view} {edit} />
