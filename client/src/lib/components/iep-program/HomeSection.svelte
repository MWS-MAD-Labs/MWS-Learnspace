<script lang="ts">
  import { PointList, PointsInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.HOME);
  const draft = $derived(state.draft as IepProgramContent["HOME"]);
</script>

{#snippet view()}
  {#if saved.points.length === 0}
    <p class="muted">{IepProgramText.NOTHING_YET}</p>
  {:else}
    <PointList points={saved.points} />
  {/if}
{/snippet}

{#snippet edit()}
  <PointsInput id="program-home" label={IepProgramFieldText.POINTS} points={draft.points} max={LIMITS.IEP_PROGRAM_POINTS_MAX} pointMax={LIMITS.IEP_PROGRAM_TEXT_MAX} onchange={(points) => (draft.points = points)} />
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.HOME} {view} {edit} />
