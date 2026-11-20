<script lang="ts">
  import { Button, CheckboxGroup, Dialog, RadioGroup, Select, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, GoalCatalogText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssDirection, MtssProgressMode } from "#lib/constants/mtss.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssGoalCatalogState } from "#lib/stores/mtss-goal-catalog.svelte.ts";
  import { CRITERIA_BY_MODE } from "#lib/utils/mtss-goal-catalog.ts";
  import { CRITERION_LABEL, TIERS, TIER_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { goals }: { goals: MtssGoalCatalogState } = $props();

  const form = $derived(goals.form);
  // The focus area of a goal being changed stays in the list even when it was retired since.
  const areaOptions = $derived([...goals.areas, ...(goals.editing && !goals.areas.some((area) => area.id === goals.editing!.focus_area.id) ? [goals.editing.focus_area] : [])].map((area) => ({ value: area.id, label: area.name })));
  const tiers = TIERS.map((tier) => ({ value: tier, label: TIER_LABEL[tier] }));
  const modes = [
    { value: MtssProgressMode.QUANTITATIVE, label: GoalCatalogText.MODE_NUMBER },
    { value: MtssProgressMode.QUALITATIVE, label: GoalCatalogText.MODE_LEVEL },
  ];
  const directions = [
    { value: MtssDirection.HIGHER_IS_BETTER, label: GoalCatalogText.DIRECTION_HIGHER },
    { value: MtssDirection.LOWER_IS_BETTER, label: GoalCatalogText.DIRECTION_LOWER },
  ];
  const criteria = $derived(form?.mode ? CRITERIA_BY_MODE[form.mode].map((criterion) => ({ value: criterion, label: CRITERION_LABEL[criterion] })) : []);
</script>

<Dialog id="goal-template" title={goals.editing ? GoalCatalogText.TITLE_EDIT : GoalCatalogText.TITLE_ADD} open={form !== null} onclose={() => goals.close()} wide>
  {#if form}
    <form
      id="goal-template-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        void goals.save();
      }}
    >
      <p class="muted">{GoalCatalogText.FORM_NOTE}</p>
      <Select id="goal-focus-area" label={GoalCatalogText.FORM_FOCUS_AREA} required options={areaOptions} value={form.focus_area_id === "" ? undefined : form.focus_area_id} placeholder={GoalCatalogText.FORM_FOCUS_AREA} onchange={(value) => goals.setFocusArea(value)} />
      <CheckboxGroup id="goal-tiers" legend={GoalCatalogText.FORM_TIERS} required options={tiers} values={form.tiers} onchange={(values) => goals.setTiers(values)} />
      <TextInput id="goal-title" label={GoalCatalogText.FORM_GOAL_TITLE} maxlength={LIMITS.MTSS_GOAL_TITLE_MAX} showCount required value={form.title} oninput={(value) => goals.setTitle(value)} />
      <RadioGroup id="goal-mode" legend={GoalCatalogText.FORM_MODE} stacked required options={modes} value={form.mode ?? undefined} onchange={(mode) => goals.setMode(mode)} />
      {#if goals.quantitative}
        <TextInput id="goal-unit" label="{GoalCatalogText.FORM_UNIT} ({GoalCatalogText.FORM_UNIT_HINT})" maxlength={LIMITS.MTSS_UNIT_MAX} showCount required value={form.unit} oninput={(value) => goals.setUnit(value)} />
        <RadioGroup id="goal-direction" legend={GoalCatalogText.FORM_DIRECTION} stacked required options={directions} value={form.direction ?? undefined} onchange={(direction) => goals.setDirection(direction)} />
      {/if}
      {#if form.mode}
        <CheckboxGroup id="goal-criteria" legend={GoalCatalogText.FORM_CRITERIA} required options={criteria} values={form.criteria} onchange={(values) => goals.setCriteria(values)} />
      {/if}
      {#if goals.refusal}
        <p class="error" role="alert">{goals.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => goals.close()} />
    <Button label={GoalCatalogText.SAVE} type={ButtonType.SUBMIT} form="goal-template-fields" loading={goals.saving} disabled={!goals.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
