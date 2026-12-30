<script lang="ts">
  import { RadioGroup, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepConsentDecision, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { CONSENT_LABEL, consentToFinish } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.CONSENT);
  const draft = $derived(state.draft as IepProgramContent["CONSENT"]);
  const editing = $derived(state.editing === IepProgramSection.CONSENT);
  const options = Object.values(IepConsentDecision).map((value) => ({ value, label: CONSENT_LABEL[value] }));
</script>

{#snippet view()}
  {#if saved.decision === null}
    <p class="muted">{state.program!.can_record_consent ? IepProgramText.CONSENT_NONE : IepProgramText.CONSENT_LATER}</p>
  {:else}
    <dl class="consent">
      <div><dt>{IepProgramFieldText.DECISION}</dt><dd>{CONSENT_LABEL[saved.decision]}</dd></div>
      <div><dt>{IepProgramFieldText.FULL_NAME}</dt><dd>{saved.name || IepProgramText.NOTHING_YET}</dd></div>
      <div><dt>{IepProgramFieldText.DATE}</dt><dd>{saved.date ?? IepProgramText.NOTHING_YET}</dd></div>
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

<ProgramSectionCard {state} section={IepProgramSection.CONSENT} {view} {edit} unfinished={editing && draft ? consentToFinish(draft) : undefined} />

<style lang="scss">
  .consent {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  dd {
    margin: var(--space-1) 0 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
</style>
