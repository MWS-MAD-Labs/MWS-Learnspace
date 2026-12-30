<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, TextInput, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { emptyImpact, emptyNeed, emptyStrength, lengthError } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AddRow from "./AddRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  // As the document of the school has it: strengths, needs, and impacts on learning are three separate lists of areas.
  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.PERFORMANCE);
  const draft = $derived(state.draft as IepProgramContent["PERFORMANCE"]);
</script>

{#snippet view()}
  <section class="stack" aria-label={IepProgramFieldText.ASSESSMENTS}>
    <p class="sub">{IepProgramFieldText.ASSESSMENTS}</p>
    {#if saved.assessments === ""}
      <p class="muted">{IepProgramText.NOTHING_YET}</p>
    {:else}
      <p class="line">{saved.assessments}</p>
    {/if}
  </section>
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
  <section class="stack" aria-label={IepProgramFieldText.IMPACT}>
    <p class="sub">{IepProgramFieldText.IMPACT}</p>
    {#if saved.impacts.length === 0}
      <p class="muted">{IepProgramText.NOTHING_YET}</p>
    {:else}
      <ol class="areas">
        {#each saved.impacts as item (item.area)}
          <li><strong>{item.area}</strong><p>{item.text}</p></li>
        {/each}
      </ol>
    {/if}
  </section>
{/snippet}

{#snippet edit()}
  <div class="stack">
    <p class="sub">{IepProgramFieldText.ASSESSMENTS}</p>
    <TextInput
      id="program-assessments"
      label={IepProgramFieldText.ASSESSMENTS}
      hideLabel
      placeholder={IepProgramText.ASSESSMENTS_PLACEHOLDER}
      maxlength={LIMITS.IEP_PROGRAM_LINE_MAX}
      showCount
      error={lengthError(draft.assessments, LIMITS.IEP_PROGRAM_LINE_MAX)}
      bind:value={draft.assessments}
    />

    <p class="sub">{IepProgramFieldText.STRENGTHS}</p>
    <ul class="rows">
      {#each draft.strengths as item, index (index)}
        <li class="row">
          <TextInput id="program-strength-area-{index}" label={IepProgramFieldText.AREA} required maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} showCount bind:value={item.area} />
          <Textarea id="program-strength-{index}" label={IepProgramFieldText.STRENGTHS} required rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.text} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE_STRENGTH} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.strengths.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if draft.strengths.length < LIMITS.IEP_PROGRAM_AREAS_MAX}
      <AddRow label={IepProgramText.ADD_STRENGTH} onclick={() => draft.strengths.push(emptyStrength(""))} />
    {/if}

    <p class="sub">{IepProgramFieldText.NEEDS}</p>
    <ul class="rows">
      {#each draft.needs as item, index (index)}
        <li class="row">
          <TextInput id="program-need-area-{index}" label={IepProgramFieldText.AREA} required maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} showCount bind:value={item.area} />
          <Textarea id="program-need-{index}" label={IepProgramFieldText.NEEDS} required rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.text} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE_NEED} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.needs.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if draft.needs.length < LIMITS.IEP_PROGRAM_AREAS_MAX}
      <AddRow label={IepProgramText.ADD_NEED} onclick={() => draft.needs.push(emptyNeed(""))} />
    {/if}

    <p class="sub">{IepProgramFieldText.IMPACT}</p>
    <ul class="rows">
      {#each draft.impacts as item, index (index)}
        <li class="row">
          <TextInput id="program-impact-area-{index}" label={IepProgramFieldText.AREA} required maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} showCount bind:value={item.area} />
          <Textarea id="program-impact-{index}" label={IepProgramFieldText.IMPACT} required rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.text} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE_IMPACT} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.impacts.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if draft.impacts.length < LIMITS.IEP_PROGRAM_AREAS_MAX}
      <AddRow label={IepProgramText.ADD_IMPACT} onclick={() => draft.impacts.push(emptyImpact(""))} />
    {/if}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.PERFORMANCE} {view} {edit} />

<style lang="scss">
  .line {
    margin: 0;
    font-size: var(--text-sm);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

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
