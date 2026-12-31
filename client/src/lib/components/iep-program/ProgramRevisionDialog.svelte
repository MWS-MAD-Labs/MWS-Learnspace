<script lang="ts">
  import { Button, Dialog } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepPointText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramCommand } from "#lib/constants/iep-program.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { SECTION_TITLE, pointsToSend, sectionNumber } from "#lib/utils/iep-program.ts";

  // Every point about to be sent, under the section it opens again.
  let { state }: { state: IepProgramState } = $props();
  const groups = $derived(state.program ? pointsToSend(state.program) : []);
</script>

<Dialog id="program-revision" title={IepPointText.REQUEST_TITLE} open={state.asking === IepProgramCommand.REQUEST_REVISION} onclose={() => state.closeAsking()}>
  <div class="groups">
    <p>{IepPointText.REQUEST_HINT}</p>
    {#each groups as { section, points } (section)}
      <section class="group" aria-labelledby="program-revision-{section}">
        <h3 id="program-revision-{section}">{sectionNumber(section)} {SECTION_TITLE[section]}</h3>
        <ol>
          {#each points as point (point.id)}<li>{point.text}</li>{/each}
        </ol>
      </section>
    {/each}
    {#if state.refusal}<p class="refusal" role="alert">{state.refusal}</p>{/if}
  </div>
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.closeAsking()} />
    <Button label={IepProgramText.REQUEST_REVISION} loading={state.saving} onclick={() => void state.confirm()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .groups {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    font-size: var(--text-sm);
  }

  p,
  h3,
  ol {
    margin: 0;
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  h3 {
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  ol {
    padding-inline-start: var(--space-5);
  }

  li {
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .refusal {
    color: var(--color-danger);
  }
</style>
