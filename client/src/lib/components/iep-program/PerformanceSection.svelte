<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, Select, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { emptyNeed, emptyStrength, freeArea } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AddRow from "./AddRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  // As the document of the school has it: the areas the student is strong in, and apart from them the areas of need, each with its impact on learning.
  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.PERFORMANCE);
  const draft = $derived(state.draft as IepProgramContent["PERFORMANCE"]);
  const optionsFor = (taken: readonly { area: string }[]) => state.options(IepCatalogKind.PERFORMANCE_AREA, taken.map((item) => item.area)).map((option) => ({ value: option.value, label: option.label }));
  const strengthAreas = $derived(draft ? optionsFor(draft.strengths) : []);
  const needAreas = $derived(draft ? optionsFor(draft.needs) : []);
  const freeStrength = $derived(draft ? freeArea(strengthAreas, draft.strengths) : undefined);
  const freeNeed = $derived(draft ? freeArea(needAreas, draft.needs) : undefined);
</script>

{#snippet view()}
  <dl class="read">
    <div><dt>{IepProgramFieldText.ASSESSMENTS}</dt><dd>{saved.assessments}</dd></div>
  </dl>
  <section class="stack" aria-label={IepProgramFieldText.STRENGTHS}>
    <p class="sub">{IepProgramFieldText.STRENGTHS}</p>
    {#if saved.strengths.length === 0}
      <p class="muted">{IepProgramText.NOTHING_YET}</p>
    {:else}
      <ol class="areas">
        {#each saved.strengths as item (item.area)}
          <li><strong>{item.area}</strong><p>{item.text}</p></li>
        {/each}
      </ol>
    {/if}
  </section>
  <section class="stack" aria-label={IepProgramFieldText.NEEDS}>
    <p class="sub">{IepProgramFieldText.NEEDS}</p>
    {#if saved.needs.length === 0}
      <p class="muted">{IepProgramText.NOTHING_YET}</p>
    {:else}
      <ol class="areas">
        {#each saved.needs as item (item.area)}
          <li><strong>{item.area}</strong><p>{item.text}</p></li>
        {/each}
      </ol>
    {/if}
  </section>
  {#if saved.needs.length > 0}
    <section class="stack" aria-label={IepProgramFieldText.IMPACT}>
      <p class="sub">{IepProgramFieldText.IMPACT}</p>
      <ol class="areas">
        {#each saved.needs as item (item.area)}
          <li><strong>{item.area}</strong><p>{item.impact}</p></li>
        {/each}
      </ol>
    </section>
  {/if}
{/snippet}

{#snippet edit()}
  <div class="stack">
    <Textarea id="program-assessments" label={IepProgramFieldText.ASSESSMENTS} rows={2} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={draft.assessments} />

    <p class="sub">{IepProgramFieldText.STRENGTHS}</p>
    <ul class="rows">
      {#each draft.strengths as item, index (index)}
        <li class="row">
          <Select id="program-strength-area-{index}" label={IepProgramFieldText.AREA} options={strengthAreas} value={item.area} onchange={(value) => (item.area = value)} />
          <Textarea id="program-strength-{index}" label={IepProgramFieldText.STRENGTHS} required rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.text} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE_STRENGTH} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.strengths.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if freeStrength !== undefined && draft.strengths.length < LIMITS.IEP_PROGRAM_AREAS_MAX}
      <AddRow label={IepProgramText.ADD_STRENGTH} onclick={() => draft.strengths.push(emptyStrength(freeStrength))} />
    {/if}

    <p class="sub">{IepProgramFieldText.NEEDS}</p>
    <ul class="rows">
      {#each draft.needs as item, index (index)}
        <li class="row">
          <Select id="program-need-area-{index}" label={IepProgramFieldText.AREA} options={needAreas} value={item.area} onchange={(value) => (item.area = value)} />
          <Textarea id="program-need-{index}" label={IepProgramFieldText.NEEDS} required rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.text} />
          <Textarea id="program-impact-{index}" label={IepProgramFieldText.IMPACT} required rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.impact} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE_NEED} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.needs.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if freeNeed !== undefined && draft.needs.length < LIMITS.IEP_PROGRAM_AREAS_MAX}
      <AddRow label={IepProgramText.ADD_NEED} onclick={() => draft.needs.push(emptyNeed(freeNeed))} />
    {/if}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.PERFORMANCE} {view} {edit} />

<style lang="scss">
  .areas {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding-inline-start: var(--space-5);

    p {
      margin: var(--space-1) 0 0;
      white-space: pre-line;
    }
  }
</style>
