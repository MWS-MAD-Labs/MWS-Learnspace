<script lang="ts">
  import { tick } from "svelte";
  import { ActionsMenu, AddButton, TabList, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepByTimetable, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { ACCOMMODATION_KINDS, amountLabel, duplicateError, rateLabel, subjectsLeft, type AccommodationKind } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AdaptationTable from "./AdaptationTable.svelte";
  import AmountInput from "./AmountInput.svelte";
  import LinesPanel from "./LinesPanel.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";
  import RateInput from "./RateInput.svelte";

  // The services as the school's form has them: A. Academic, B. Non-academic, then the three kinds of accommodation, one at a time under their tabs.
  type Services = IepProgramContent["SERVICES"];
  let { state: programState }: { state: IepProgramState } = $props();
  let kind = $state<AccommodationKind>("instructional");

  const TABS = "program-accommodation";
  const WORDS = { max: LIMITS.IEP_PROGRAM_LABEL_MAX, addLabel: IepProgramText.ADD_ACCOMMODATION, removeLabel: IepProgramText.REMOVE_ACCOMMODATION, placeholder: IepProgramText.ACCOMMODATION_PLACEHOLDER };
  const saved = $derived(programState.program!.content.SERVICES);
  const draft = $derived(programState.draft as Services);
  const facts = $derived(
    [
      { label: IepProgramFieldText.DURATION, value: saved.non_academic.duration ? amountLabel(saved.non_academic.duration) : "" },
      { label: IepProgramFieldText.FREQUENCY, value: saved.non_academic.frequency ? rateLabel(saved.non_academic.frequency) : "" },
      { label: IepProgramFieldText.LOCATION, value: saved.non_academic.location },
    ].filter((fact) => fact.value !== ""),
  );
  const subjectRows = (services: Services) => services.subjects.map((entry) => ({ name: entry.subject, adaptation: entry.adaptation }));
  const serviceRows = (services: Services) => services.non_academic.items.map((entry) => ({ name: entry.item, adaptation: entry.adaptation }));
  const subjectMenu = $derived(
    draft ? subjectsLeft(programState.classSubjects, draft.subjects).map((row) => ({ label: row.name, action: () => draft.subjects.push({ subject_id: row.id, subject: row.name, adaptation: null }) })) : [],
  );

  const addService = async () => {
    const index = draft.non_academic.items.push({ item: "", adaptation: null }) - 1;
    await tick();
    document.getElementById(`program-non-academic-${index}`)?.focus();
  };
</script>

{#snippet accommodationTabs(services: Services)}
  <TabList id={TABS} label={IepProgramFieldText.ACCOMMODATIONS} tabs={ACCOMMODATION_KINDS.map(({ key, label }) => ({ value: key, label, count: services.accommodations[key].length, panelId: `${TABS}-panel-${key}` }))} value={kind} onchange={(next) => (kind = next)} />
{/snippet}

{#snippet view()}
  <section class="part" aria-label={IepProgramFieldText.ACADEMIC}>
    <p class="sub">{IepProgramFieldText.ACADEMIC}</p>
    <AdaptationTable id="program-subjects" legend={IepProgramFieldText.ACADEMIC} column={IepProgramFieldText.SUBJECT} rows={subjectRows(saved)} />
  </section>
  <section class="part" aria-label={IepProgramFieldText.NON_ACADEMIC}>
    <p class="sub">{IepProgramFieldText.NON_ACADEMIC}</p>
    {#if facts.length > 0}
      <dl class="facts">
        {#each facts as fact (fact.label)}<div><dt>{fact.label}</dt><dd>{fact.value}</dd></div>{/each}
      </dl>
    {/if}
    <AdaptationTable id="program-services" legend={IepProgramFieldText.NON_ACADEMIC} column={IepProgramFieldText.SERVICE} rows={serviceRows(saved)} />
  </section>
  <section class="part" aria-label={IepProgramFieldText.ACCOMMODATIONS}>
    <p class="sub">{IepProgramFieldText.ACCOMMODATIONS}</p>
    {@render accommodationTabs(saved)}
    {#each ACCOMMODATION_KINDS as { key } (key)}
      <div role="tabpanel" id="{TABS}-panel-{key}" aria-labelledby="{TABS}-{key}" hidden={key !== kind}>
        <LinesPanel id="{TABS}-{key}" {...WORDS} items={saved.accommodations[key]} />
      </div>
    {/each}
  </section>
{/snippet}

{#snippet serviceName(index: number)}
  <TextInput
    id="program-non-academic-{index}"
    label="{IepProgramFieldText.SERVICE} {index + 1}"
    hideLabel
    placeholder={IepProgramText.NON_ACADEMIC_PLACEHOLDER}
    maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX}
    showCount
    error={duplicateError(draft.non_academic.items.map((entry) => entry.item), index)}
    bind:value={draft.non_academic.items[index]!.item}
  />
{/snippet}

{#snippet edit()}
  <section class="part" aria-label={IepProgramFieldText.ACADEMIC}>
    <div class="head">
      <p class="sub">{IepProgramFieldText.ACADEMIC}</p>
      <ActionsMenu id="program-subject-menu" label={IepProgramText.ADD_SUBJECT} items={subjectMenu} add />
    </div>
    <AdaptationTable id="program-subjects" legend={IepProgramFieldText.ACADEMIC} column={IepProgramFieldText.SUBJECT} rows={subjectRows(draft)} removeLabel={IepProgramText.REMOVE_SUBJECT} onmark={(index, adaptation) => (draft.subjects[index]!.adaptation = adaptation)} onremove={(index) => draft.subjects.splice(index, 1)} />
  </section>
  <section class="part" aria-label={IepProgramFieldText.NON_ACADEMIC}>
    <div class="head">
      <p class="sub">{IepProgramFieldText.NON_ACADEMIC}</p>
      <AddButton label={IepProgramText.ADD_NON_ACADEMIC} size={ButtonSize.COMPACT} disabled={draft.non_academic.items.length >= LIMITS.IEP_PROGRAM_ITEMS_MAX} onclick={addService} />
    </div>
    <div class="when">
      <AmountInput id="program-duration" label={IepProgramFieldText.DURATION} value={draft.non_academic.duration} onchange={(value) => (draft.non_academic.duration = value === IepByTimetable.TIMETABLE ? null : value)} />
      <RateInput id="program-frequency" label={IepProgramFieldText.FREQUENCY} value={draft.non_academic.frequency} onchange={(value) => (draft.non_academic.frequency = value === IepByTimetable.TIMETABLE ? null : value)} />
      <TextInput id="program-location" label={IepProgramFieldText.LOCATION} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={draft.non_academic.location} />
    </div>
    <AdaptationTable id="program-services" legend={IepProgramFieldText.NON_ACADEMIC} column={IepProgramFieldText.SERVICE} rows={serviceRows(draft)} removeLabel={IepProgramText.REMOVE_NON_ACADEMIC} nameInput={serviceName} onmark={(index, adaptation) => (draft.non_academic.items[index]!.adaptation = adaptation)} onremove={(index) => draft.non_academic.items.splice(index, 1)} />
  </section>
  <section class="part" aria-label={IepProgramFieldText.ACCOMMODATIONS}>
    <p class="sub">{IepProgramFieldText.ACCOMMODATIONS}</p>
    {@render accommodationTabs(draft)}
    <!-- All three stay on the page, so words typed under one tab are there on the way back. -->
    {#each ACCOMMODATION_KINDS as { key } (key)}
      <div role="tabpanel" id="{TABS}-panel-{key}" aria-labelledby="{TABS}-{key}" hidden={key !== kind}>
        <LinesPanel id="{TABS}-{key}" {...WORDS} items={draft.accommodations[key]} onchange={(items) => (draft.accommodations[key] = items)} />
      </div>
    {/each}
  </section>
{/snippet}

<ProgramSectionCard state={programState} section={IepProgramSection.SERVICES} {view} {edit} />

<style lang="scss">
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);

    & + .part {
      margin-top: var(--space-2);
      padding-top: var(--space-5);
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  // The three tabs with their counts fit on a phone.
  @media (max-width: 40rem) {
    .part :global(.tabs) {
      gap: var(--space-3);
    }

    .part :global(.tab) {
      gap: var(--space-1);
    }
  }

  // Three beside each other the width of the card, one under the other on a narrow screen.
  .when,
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: var(--space-4);
    align-items: start;
  }

  .facts {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);

    dt {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
  }
</style>
