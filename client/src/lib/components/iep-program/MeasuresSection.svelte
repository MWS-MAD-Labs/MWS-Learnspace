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

{#snippet chosen(label: string, items: readonly string[], other = "")}
  <div class="side">
    <dt>{label}</dt>
    <dd>
      {#if items.length > 0}<ul>{#each items as item (item)}<li>{item}</li>{/each}</ul>{/if}
      {#if other}<div><p class="kicker">{IepProgramFieldText.OTHER}</p><p class="said">{other}</p></div>{/if}
      {#if items.length === 0 && !other}<p class="none">{IepProgramText.NOTHING_YET}</p>{/if}
    </dd>
  </div>
{/snippet}

{#snippet view()}
  <dl class="sides read-sides">
    {@render chosen(IepProgramFieldText.METHODS, saved.methods, saved.other)}
    {@render chosen(IepProgramFieldText.COMMUNICATION, saved.communication)}
  </dl>
{/snippet}

{#snippet edit()}
  <div class="sides">
    <ChoiceList id="program-methods" legend={IepProgramFieldText.METHODS} options={state.options(IepCatalogKind.EVALUATION_METHOD, draft.methods)} values={draft.methods} onchange={(values) => (draft.methods = values)}>
      <Textarea id="program-other" label={IepProgramFieldText.OTHER} rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={draft.other} />
    </ChoiceList>
    <ChoiceList id="program-communication" legend={IepProgramFieldText.COMMUNICATION} options={state.options(IepCatalogKind.PARENT_COMMUNICATION, draft.communication)} values={draft.communication} onchange={(values) => (draft.communication = values)} />
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.MEASURES} {view} {edit} />

<style lang="scss">
  // How progress is measured on the left, how the parents hear of it on the right; one under the other on a narrow screen, in the order of the document.
  .sides {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: var(--space-4);
    align-items: start;
    margin: 0;
  }

  // Read, both panels are as tall as each other.
  .read-sides {
    align-items: stretch;
  }

  .side {
    min-width: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    overflow: hidden;
    font-size: var(--text-sm);
    line-height: 1.6;
  }

  dt {
    padding: var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
    font-weight: 500;
  }

  dd {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: var(--space-3) var(--space-4);
    overflow-wrap: anywhere;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding-inline-start: var(--space-4);
  }

  p {
    margin: 0;
  }

  .kicker {
    font-weight: 600;
  }

  .said {
    white-space: pre-line;
  }

  .none {
    color: var(--color-text-muted);
  }
</style>
