<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { tick } from "svelte";
  import { AddButton, Button, EmptyState } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { serviceFacts, servicesToFinish } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";
  import ServiceForm from "./ServiceForm.svelte";
  import SupportList from "./SupportList.svelte";

  // The services on their days: read, each in a box of its own; edited, a list that folds with one open at a time.
  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.SCHEDULE);
  const draft = $derived(state.draft as IepProgramContent["SCHEDULE"]);
  const editing = $derived(state.editing === IepProgramSection.SCHEDULE);

  const addService = async () => {
    state.addService();
    await tick();
    document.getElementById(`program-schedule-name-${state.openService}`)?.focus();
  };
</script>

{#snippet view()}
  {#if saved.services.length === 0}<p class="muted">{IepProgramText.NOTHING_YET}</p>{/if}
  {#each saved.services as service, index (index)}
    {@const facts = serviceFacts(service)}
    <article class="service" aria-label={service.name}>
      <h3>{service.name}</h3>
      {#if facts.length > 0}
        <dl>
          {#each facts as fact (fact.label)}<div class:wide={fact.wide}><dt>{fact.label}</dt><dd>{#if fact.support}<SupportList id="program-schedule-{index}-{fact.support}" kind={fact.support} services={state.program!.content.SERVICES} />{:else}{fact.value}{/if}</dd></div>{/each}
        </dl>
      {/if}
    </article>
  {/each}
{/snippet}

{#snippet edit()}
  {#if draft.services.length === 0}
    <EmptyState title={IepProgramText.NO_SERVICE_TITLE} message={IepProgramText.NO_SERVICE_MESSAGE}>
      {#snippet action()}<Button label={IepProgramText.ADD_SERVICE} size={ButtonSize.COMPACT} leading={Plus} onclick={addService} />{/snippet}
    </EmptyState>
  {:else}
    <div class="head">
      <p class="title">{IepProgramFieldText.SERVICES} <span class="count">{draft.services.length}/{LIMITS.IEP_PROGRAM_SERVICES_MAX}</span></p>
      <AddButton label={IepProgramText.ADD_SERVICE} size={ButtonSize.COMPACT} disabled={draft.services.length >= LIMITS.IEP_PROGRAM_SERVICES_MAX} onclick={addService} />
    </div>
    <div class="list">
      {#each draft.services as service, index (service)}
        <ServiceForm {state} bind:service={draft.services[index]!} {index} />
      {/each}
    </div>
  {/if}
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.SCHEDULE} {view} {edit} unfinished={editing && draft ? servicesToFinish(draft) : undefined} />

<style lang="scss">
  .service,
  .list {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  .service {
    overflow: hidden;
    font-size: var(--text-sm);
  }

  h3 {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    background: var(--color-surface-sunken);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  // Three facts beside each other, the focus the whole width under them.
  dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .wide {
    grid-column: 1 / -1;
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  dd {
    margin: var(--space-1) 0 0;
    line-height: 1.5;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .count {
    margin-inline-start: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }
</style>
