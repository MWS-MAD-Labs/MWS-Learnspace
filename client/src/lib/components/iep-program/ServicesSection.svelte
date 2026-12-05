<script lang="ts">
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepAdaptation, IepByTimetable, IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { TextInput } from "#lib/components/ui/index.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { amountLabel, rateLabel } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AdaptationTable from "./AdaptationTable.svelte";
  import AmountInput from "./AmountInput.svelte";
  import ChecklistPanel from "./ChecklistPanel.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";
  import RateInput from "./RateInput.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.SERVICES);
  const draft = $derived(state.draft as IepProgramContent["SERVICES"]);
  const lists = [
    { key: "instructional", kind: IepCatalogKind.ACCOMMODATION_INSTRUCTIONAL, legend: IepProgramFieldText.INSTRUCTIONAL },
    { key: "environment", kind: IepCatalogKind.ACCOMMODATION_ENVIRONMENT, legend: IepProgramFieldText.ENVIRONMENT },
    { key: "assessment", kind: IepCatalogKind.ACCOMMODATION_ASSESSMENT, legend: IepProgramFieldText.ASSESSMENT },
  ] as const;

  // Every item of the list is a row to mark; an item taken off the list stays while the IEP holds it.
  const rowsOf = (kind: IepCatalogKind, chosen: { name: string; adaptation: IepAdaptation | null }[]) =>
    state.options(kind, chosen.map((entry) => entry.name)).map((option) => ({ name: option.value, adaptation: chosen.find((entry) => entry.name.toLowerCase() === option.value.toLowerCase())?.adaptation ?? null }));

  const subjectRows = $derived(rowsOf(IepCatalogKind.SUBJECT, draft?.subjects.map((entry) => ({ name: entry.subject, adaptation: entry.adaptation })) ?? []));
  const serviceRows = $derived(rowsOf(IepCatalogKind.NON_ACADEMIC_SERVICE, draft?.non_academic.items.map((entry) => ({ name: entry.item, adaptation: entry.adaptation })) ?? []));

  // A subject is the one of Central with that name; one written before that keeps having no id.
  const subjectIdOf = (name: string) => draft.subjects.find((entry) => entry.subject === name)?.subject_id ?? state.catalog.find((item) => item.kind === IepCatalogKind.SUBJECT && item.label === name)?.id ?? null;
  const markSubject = (name: string, adaptation: IepAdaptation | null) => {
    const rest = draft.subjects.filter((entry) => entry.subject !== name);
    draft.subjects = adaptation === null ? rest : [...rest, { subject_id: subjectIdOf(name), subject: name, adaptation }];
  };
  const markService = (name: string, adaptation: IepAdaptation | null) => {
    const rest = draft.non_academic.items.filter((entry) => entry.item !== name);
    draft.non_academic.items = adaptation === null ? rest : [...rest, { item: name, adaptation }];
  };
</script>

{#snippet view()}
  <div class="stack">
    <p class="sub">{IepProgramFieldText.SUBJECT}</p>
    <AdaptationTable id="program-subjects" legend={IepProgramFieldText.SUBJECT} column={IepProgramFieldText.SUBJECT} rows={saved.subjects.map((entry) => ({ name: entry.subject, adaptation: entry.adaptation }))} readonly />
    <p class="sub">{IepProgramFieldText.NON_ACADEMIC}</p>
    {#if saved.non_academic.duration || saved.non_academic.frequency || saved.non_academic.location}
      <dl class="read">
        {#if saved.non_academic.duration}<div><dt>{IepProgramFieldText.DURATION}</dt><dd>{amountLabel(saved.non_academic.duration)}</dd></div>{/if}
        {#if saved.non_academic.frequency}<div><dt>{IepProgramFieldText.FREQUENCY}</dt><dd>{rateLabel(saved.non_academic.frequency)}</dd></div>{/if}
        {#if saved.non_academic.location}<div><dt>{IepProgramFieldText.LOCATION}</dt><dd>{saved.non_academic.location}</dd></div>{/if}
      </dl>
    {/if}
    <AdaptationTable id="program-services" legend={IepProgramFieldText.NON_ACADEMIC} column={IepProgramFieldText.ITEMS} rows={saved.non_academic.items.map((entry) => ({ name: entry.item, adaptation: entry.adaptation }))} readonly />
    <div class="columns">
      {#each lists as list (list.key)}
        <section class="column" aria-label={list.legend}>
          <h3>{list.legend}</h3>
          {#if saved.accommodations[list.key].length === 0}
            <p class="muted">{IepProgramText.NOTHING_YET}</p>
          {:else}
            <ul>
              {#each saved.accommodations[list.key] as label (label)}<li>{label}</li>{/each}
            </ul>
          {/if}
        </section>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet edit()}
  <div class="stack">
    <p class="sub">{IepProgramFieldText.SUBJECT}</p>
    <AdaptationTable id="program-subjects" legend={IepProgramFieldText.SUBJECT} column={IepProgramFieldText.SUBJECT} rows={subjectRows} onchange={markSubject} />
    <p class="sub">{IepProgramFieldText.NON_ACADEMIC}</p>
    <AdaptationTable id="program-services" legend={IepProgramFieldText.NON_ACADEMIC} column={IepProgramFieldText.ITEMS} rows={serviceRows} onchange={markService} />
    <AmountInput id="program-duration" label={IepProgramFieldText.DURATION} value={draft.non_academic.duration} onchange={(value) => (draft.non_academic.duration = value === IepByTimetable.TIMETABLE ? null : value)} />
    <RateInput id="program-frequency" label={IepProgramFieldText.FREQUENCY} value={draft.non_academic.frequency} onchange={(value) => (draft.non_academic.frequency = value === IepByTimetable.TIMETABLE ? null : value)} />
    <TextInput id="program-location" label={IepProgramFieldText.LOCATION} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={draft.non_academic.location} />
    <div class="panels">
      {#each lists as list (list.key)}
        <ChecklistPanel id="program-accommodation-{list.key}" legend={list.legend} options={state.options(list.kind, draft.accommodations[list.key])} values={draft.accommodations[list.key]} onchange={(values) => (draft.accommodations[list.key] = values)} />
      {/each}
    </div>
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.SERVICES} {view} {edit} />

<style lang="scss">
  // The three kinds of accommodation side by side as the school's form has them, one under the other on a narrow screen.
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: var(--space-3);
    align-items: start;
  }

  .panels {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: var(--space-3);
    align-items: start;
  }

  .column {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    overflow: hidden;
  }

  h3 {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .column ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: var(--space-3) var(--space-4) var(--space-3) var(--space-6);
    font-size: var(--text-sm);
    line-height: 1.6;
  }

  .column .muted {
    padding: var(--space-3) var(--space-4);
  }
</style>
