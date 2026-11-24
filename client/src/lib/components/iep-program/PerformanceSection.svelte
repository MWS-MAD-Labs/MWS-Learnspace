<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, Select, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { emptyArea } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AddRow from "./AddRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.PERFORMANCE);
  const draft = $derived(state.draft as IepProgramContent["PERFORMANCE"]);
  const areas = $derived(state.options(IepCatalogKind.PERFORMANCE_AREA, draft?.areas.map((item) => item.area) ?? []).map((option) => ({ value: option.value, label: option.label })));
  const free = $derived(areas.find((option) => !draft.areas.some((item) => item.area.toLowerCase() === option.value.toLowerCase()))?.value);
</script>

{#snippet view()}
  <dl class="read">
    <div><dt>{IepProgramFieldText.ASSESSMENTS}</dt><dd>{saved.assessments}</dd></div>
  </dl>
  {#if saved.areas.length === 0}
    <p class="muted">{IepProgramText.NOTHING_YET}</p>
  {/if}
  {#each saved.areas as item (item.area)}
    <div class="stack">
      <p class="sub">{item.area}</p>
      <dl class="read">
        <div><dt>{IepProgramFieldText.STRENGTHS}</dt><dd>{item.strengths}</dd></div>
        <div><dt>{IepProgramFieldText.NEEDS}</dt><dd>{item.needs}</dd></div>
        <div><dt>{IepProgramFieldText.IMPACT}</dt><dd>{item.impact}</dd></div>
      </dl>
    </div>
  {/each}
{/snippet}

{#snippet edit()}
  <div class="stack">
    <Textarea id="program-assessments" label={IepProgramFieldText.ASSESSMENTS} rows={2} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={draft.assessments} />
    <ul class="rows">
      {#each draft.areas as item, index (index)}
        <li class="row">
          <Select id="program-area-{index}" label={IepProgramFieldText.AREA} options={areas} value={item.area} onchange={(value) => (item.area = value)} />
          <Textarea id="program-strengths-{index}" label={IepProgramFieldText.STRENGTHS} required rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.strengths} />
          <Textarea id="program-needs-{index}" label={IepProgramFieldText.NEEDS} required rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.needs} />
          <Textarea id="program-impact-{index}" label={IepProgramFieldText.IMPACT} required rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.impact} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.areas.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if free !== undefined && draft.areas.length < LIMITS.IEP_PROGRAM_AREAS_MAX}
      <AddRow label={IepProgramText.ADD} onclick={() => draft.areas.push(emptyArea(free))} />
    {/if}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.PERFORMANCE} {view} {edit} />
