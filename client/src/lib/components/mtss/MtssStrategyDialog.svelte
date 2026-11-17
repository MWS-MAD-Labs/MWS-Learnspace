<script lang="ts">
  import { Button, Checkbox, Dialog, MultiSelect, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, MtssText } from "#lib/constants/copy.ts";
  import { InputType, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssTier } from "#lib/constants/mtss.ts";
  import type { MtssStrategiesState } from "#lib/stores/mtss-strategies.svelte.ts";
  import { areaOptions, tierOptions } from "#lib/utils/mtss.ts";

  let { library }: { library: MtssStrategiesState } = $props();

  const form = $derived(library.form);
  const errors = $derived(library.touched ? library.errors : {});
  const pointsMax = LIMITS.MTSS_STRATEGY_POINTS_MAX * (LIMITS.MTSS_STRATEGY_POINT_MAX + 1);
  const tagsMax = LIMITS.MTSS_STRATEGY_TAGS_MAX * (LIMITS.MTSS_STRATEGY_TAG_MAX + 2);
</script>

<Dialog id="mtss-strategy-form" title={library.editing ? MtssText.EDIT_STRATEGY : MtssText.ADD_STRATEGY_TITLE} open={form !== null} onclose={() => library.closeForm()} wide>
  {#if form}
    <form
      id="mtss-strategy-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        library.save();
      }}
    >
      <TextInput id="mtss-strategy-name" label={MtssText.NAME_LABEL} value={form.name} maxlength={LIMITS.MTSS_STRATEGY_NAME_MAX} showCount error={errors.name} oninput={(value) => library.set("name", value)} />
      <Textarea id="mtss-strategy-overview" label={MtssText.OVERVIEW_LABEL} value={form.overview} maxlength={LIMITS.MTSS_STRATEGY_TEXT_MAX} error={errors.overview} oninput={(value) => library.set("overview", value)} />
      <Textarea id="mtss-strategy-how" label={MtssText.HOW_LABEL} value={form.how_it_works} maxlength={LIMITS.MTSS_STRATEGY_TEXT_MAX} error={errors.how_it_works} oninput={(value) => library.set("how_it_works", value)} />
      <div class="pair">
        <MultiSelect id="mtss-strategy-tiers" label={MtssText.TIERS_LABEL} options={tierOptions} values={form.tiers} error={errors.tiers} onchange={(values: MtssTier[]) => library.set("tiers", values)} />
        <MultiSelect id="mtss-strategy-areas" label={MtssText.STRATEGY_AREAS_LABEL} options={areaOptions} values={form.areas} max={LIMITS.MTSS_CASE_AREAS_MAX} error={errors.areas} onchange={(values) => library.set("areas", values)} />
      </div>
      <Textarea id="mtss-strategy-best-for" label="{MtssText.BEST_FOR_LABEL} ({MtssText.POINTS_HINT})" value={form.best_for} maxlength={pointsMax} error={errors.best_for} oninput={(value) => library.set("best_for", value)} />
      <Textarea id="mtss-strategy-steps" label="{MtssText.STEPS_LABEL} ({MtssText.POINTS_HINT})" value={form.steps} maxlength={pointsMax} error={errors.steps} oninput={(value) => library.set("steps", value)} />
      <Textarea id="mtss-strategy-materials" label="{MtssText.MATERIALS_LABEL} ({MtssText.POINTS_HINT})" value={form.materials} maxlength={pointsMax} error={errors.materials} oninput={(value) => library.set("materials", value)} />
      <div class="pair">
        <TextInput
          id="mtss-strategy-duration"
          label={MtssText.DURATION_LABEL}
          type={InputType.NUMBER}
          min={LIMITS.MTSS_STRATEGY_MINUTES_MIN}
          max={LIMITS.MTSS_STRATEGY_MINUTES_MAX}
          value={form.duration}
          error={errors.duration}
          oninput={(value) => library.set("duration", value)}
        />
        <TextInput id="mtss-strategy-tags" label="{MtssText.TAGS_LABEL} ({MtssText.TAGS_HINT})" value={form.tags} maxlength={tagsMax} showCount error={errors.tags} oninput={(value) => library.set("tags", value)} />
      </div>
      <Checkbox id="mtss-strategy-group" label={MtssText.GROUP_LABEL} checked={form.group_friendly} onchange={(checked) => library.set("group_friendly", checked)} />
      {#if library.refusal}
        <p class="refusal" role="alert">{library.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => library.closeForm()} />
    <Button label={library.editing ? MtssText.EDIT_STRATEGY : MtssText.ADD_STRATEGY} type={ButtonType.SUBMIT} form="mtss-strategy-fields" loading={library.saving} disabled={!library.canSave} />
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
    gap: var(--space-3);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
