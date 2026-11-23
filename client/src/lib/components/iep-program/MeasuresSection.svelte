<script lang="ts">
  import { Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ChoiceList from "./ChoiceList.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.MEASURES);
  const draft = $derived(state.draft as IepProgramContent["MEASURES"]);
</script>

{#snippet view()}
  <dl class="read">
    <div><dt>{IepProgramFieldText.METHODS}</dt><dd>{saved.methods.join("\n") || IepProgramText.NOTHING_YET}</dd></div>
    <div><dt>{IepProgramFieldText.OTHER}</dt><dd>{saved.other}</dd></div>
    <div><dt>{IepProgramFieldText.COMMUNICATION}</dt><dd>{saved.communication.join("\n") || IepProgramText.NOTHING_YET}</dd></div>
  </dl>
{/snippet}

{#snippet edit()}
  <div class="stack">
    <ChoiceList id="program-methods" legend={IepProgramFieldText.METHODS} options={state.options(IepCatalogKind.EVALUATION_METHOD, draft.methods)} values={draft.methods} onchange={(values) => (draft.methods = values)} />
    <Textarea id="program-other" label={IepProgramFieldText.OTHER} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={draft.other} />
    <ChoiceList id="program-communication" legend={IepProgramFieldText.COMMUNICATION} options={state.options(IepCatalogKind.PARENT_COMMUNICATION, draft.communication)} values={draft.communication} onchange={(values) => (draft.communication = values)} />
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.MEASURES} {view} {edit} />
