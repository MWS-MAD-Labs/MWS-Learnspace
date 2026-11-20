<script lang="ts">
  import { Button, CheckboxGroup, Dialog, MultiSelect, PointsInput, Switch, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, StrategyCatalogText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { MtssStrategyCatalogState } from "#lib/stores/mtss-strategy-catalog.svelte.ts";
  import { TIERS, TIER_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { strategies }: { strategies: MtssStrategyCatalogState } = $props();

  const form = $derived(strategies.form);
  const errors = $derived(strategies.visibleErrors);
  const tiers = TIERS.map((tier) => ({ value: tier, label: TIER_LABEL[tier] }));
  // The focus areas of a strategy being changed stay in the list even when one was retired since.
  const areaOptions = $derived(
    [...strategies.areas, ...(strategies.editing?.focus_areas ?? []).filter((area) => !strategies.areas.some((known) => known.id === area.id))].map((area) => ({ value: area.id, label: area.name })),
  );
</script>

<Dialog id="strategy" title={strategies.editing ? StrategyCatalogText.TITLE_EDIT : StrategyCatalogText.TITLE_ADD} open={form !== null} onclose={() => strategies.close()} wide>
  {#if form}
    <form
      id="strategy-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        void strategies.save();
      }}
    >
      <TextInput id="strategy-name" label={StrategyCatalogText.FORM_NAME} maxlength={LIMITS.MTSS_STRATEGY_NAME_MAX} showCount required value={form.name} oninput={(value) => strategies.set({ name: value })} />
      <Textarea id="strategy-overview" label={StrategyCatalogText.FORM_OVERVIEW} maxlength={LIMITS.MTSS_STRATEGY_TEXT_MAX} required value={form.overview} oninput={(value) => strategies.set({ overview: value })} />
      <Textarea id="strategy-how" label={StrategyCatalogText.FORM_HOW} maxlength={LIMITS.MTSS_STRATEGY_TEXT_MAX} required value={form.how_it_works} oninput={(value) => strategies.set({ how_it_works: value })} />
      <CheckboxGroup id="strategy-tiers" legend={StrategyCatalogText.FORM_TIERS} required options={tiers} values={form.tiers} onchange={(values) => strategies.set({ tiers: values })} />
      <MultiSelect
        id="strategy-focus-areas"
        label={StrategyCatalogText.FORM_FOCUS_AREAS}
        required
        options={areaOptions}
        values={form.focus_area_ids}
        placeholder={StrategyCatalogText.FORM_FOCUS_PLACEHOLDER}
        manyLabel={StrategyCatalogText.FORM_FOCUS_MANY}
        max={LIMITS.MTSS_STRATEGY_FOCUS_AREAS_MAX}
        onchange={(values) => strategies.set({ focus_area_ids: values })}
      />
      <PointsInput id="strategy-best-for" label={StrategyCatalogText.FORM_BEST_FOR} points={form.best_for} max={LIMITS.MTSS_STRATEGY_POINTS_MAX} pointMax={LIMITS.MTSS_STRATEGY_POINT_MAX} onchange={(points) => strategies.set({ best_for: points })} />
      <PointsInput id="strategy-steps" label={StrategyCatalogText.FORM_STEPS} points={form.steps} max={LIMITS.MTSS_STRATEGY_POINTS_MAX} pointMax={LIMITS.MTSS_STRATEGY_POINT_MAX} onchange={(points) => strategies.set({ steps: points })} />
      <PointsInput id="strategy-materials" label={StrategyCatalogText.FORM_MATERIALS} points={form.materials} max={LIMITS.MTSS_STRATEGY_POINTS_MAX} pointMax={LIMITS.MTSS_STRATEGY_POINT_MAX} onchange={(points) => strategies.set({ materials: points })} />
      <div class="pair">
        <TextInput
          id="strategy-duration"
          label={StrategyCatalogText.FORM_DURATION}
          type={InputType.NUMBER}
          min={LIMITS.MTSS_STRATEGY_MINUTES_MIN}
          max={LIMITS.MTSS_STRATEGY_MINUTES_MAX}
          value={form.duration}
          error={errors.duration}
          oninput={(value) => strategies.set({ duration: value })}
        />
        <Switch id="strategy-group" label={StrategyCatalogText.FORM_GROUP} checked={form.group_friendly} stateLabel={form.group_friendly ? StrategyCatalogText.FORM_GROUP_ON : StrategyCatalogText.FORM_GROUP_OFF} onchange={(checked) => strategies.set({ group_friendly: checked })} />
      </div>
      <PointsInput id="strategy-tags" label={StrategyCatalogText.FORM_TAGS} points={form.tags} error={errors.tags} max={LIMITS.MTSS_STRATEGY_TAGS_MAX} pointMax={LIMITS.MTSS_STRATEGY_TAG_MAX} onchange={(points) => strategies.set({ tags: points })} />
      {#if strategies.refusal}
        <p class="error" role="alert">{strategies.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => strategies.close()} />
    <Button label={StrategyCatalogText.SAVE} type={ButtonType.SUBMIT} form="strategy-fields" loading={strategies.saving} disabled={!strategies.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
    align-items: end;

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
