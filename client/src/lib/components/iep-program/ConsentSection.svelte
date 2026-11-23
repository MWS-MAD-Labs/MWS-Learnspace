<script lang="ts">
  import { RadioGroup, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepConsentDecision, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { CONSENT_LABEL } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.CONSENT);
  const draft = $derived(state.draft as IepProgramContent["CONSENT"]);
  const options = Object.values(IepConsentDecision).map((value) => ({ value, label: CONSENT_LABEL[value] }));
</script>

{#snippet view()}
  {#if saved.decision === null}
    <p class="muted">{state.program!.can_record_consent ? IepProgramText.NOTHING_YET : IepProgramText.CONSENT_LATER}</p>
  {:else}
    <dl class="read">
      <div><dt>{IepProgramFieldText.DECISION}</dt><dd>{CONSENT_LABEL[saved.decision]}</dd></div>
      <div><dt>{IepProgramFieldText.FULL_NAME}</dt><dd>{saved.name}</dd></div>
      <div><dt>{IepProgramFieldText.DATE}</dt><dd>{saved.date ?? ""}</dd></div>
    </dl>
  {/if}
{/snippet}

{#snippet edit()}
  <div class="stack">
    <RadioGroup id="program-consent" legend={IepProgramFieldText.DECISION} stacked options={options} value={draft.decision ?? undefined} onchange={(value) => (draft.decision = value)} />
    <div class="pair">
      <TextInput id="program-consent-name" label={IepProgramFieldText.FULL_NAME} maxlength={LIMITS.IEP_PROGRAM_NAME_MAX} showCount bind:value={draft.name} />
      <TextInput id="program-consent-date" type={InputType.DATE} label={IepProgramFieldText.DATE} value={draft.date ?? ""} oninput={(value) => (draft.date = value === "" ? null : value)} />
    </div>
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.CONSENT} {view} {edit} />
