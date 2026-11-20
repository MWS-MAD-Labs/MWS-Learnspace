<script lang="ts">
  import { ChoiceCards } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

  // An area this student already has a running intervention for stays in the list, but cannot be chosen.
  const options = $derived(intake.areaChoices.map((choice) => ({ value: choice.area.id, label: choice.area.name, note: choice.running ? InterventionStepText.AREA_RUNNING : undefined, disabled: choice.running })));
</script>

{#if options.length === 0}
  <p class="muted">{InterventionStepText.AREA_NONE}</p>
{:else}
  <ChoiceCards id="intervention-area" legend={InterventionStepText.AREA_LEGEND} {options} value={intake.form.focus_area_id === "" ? undefined : intake.form.focus_area_id} onchange={(value) => intake.setFocusArea(value)} minWidth="12rem" />
{/if}
{#if error}
  <p class="error" role="alert">{error}</p>
{/if}

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: var(--space-2) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
