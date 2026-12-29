<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepAdaptation, IepByTimetable, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { Button, IconButton, Select, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import type { SelectOption } from "#lib/utils/select.ts";
  import { ADAPTATION_LABEL, amountLabel, rateLabel } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AdaptationTable from "./AdaptationTable.svelte";
  import AmountInput from "./AmountInput.svelte";
  import ChecklistPanel from "./ChecklistPanel.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";
  import RateInput from "./RateInput.svelte";

  let { state: programState }: { state: IepProgramState } = $props();
  let subjectChoice = $state("");
  let newNonAcademic = $state("");

  const saved = $derived(programState.program!.content.SERVICES);
  const draft = $derived(programState.draft as IepProgramContent["SERVICES"]);
  const lists = [
    { key: "instructional", legend: IepProgramFieldText.INSTRUCTIONAL },
    { key: "environment", legend: IepProgramFieldText.ENVIRONMENT },
    { key: "assessment", legend: IepProgramFieldText.ASSESSMENT },
  ] as const;

  const subjectRows = $derived(draft?.subjects.map((entry) => ({ name: entry.subject, adaptation: entry.adaptation })) ?? []);
  const subjectOptions = $derived(
    programState.classSubjects
      .filter((row) => !draft?.subjects.some((chosen) => chosen.subject_id === row.id || chosen.subject.toLowerCase() === row.name.toLowerCase()))
      .map((row) => ({ value: row.id, label: row.name })),
  );
  const adaptationOptions: SelectOption[] = [
    { value: "", label: IepProgramText.CHOOSE_ADAPTATION },
    ...Object.values(IepAdaptation).map((value) => ({ value, label: ADAPTATION_LABEL[value] })),
  ];

  const addSubject = (id: string) => {
    const subject = programState.classSubjects.find((row) => row.id === id);
    if (!subject || draft.subjects.length >= LIMITS.IEP_PROGRAM_SUBJECTS_MAX || draft.subjects.some((entry) => entry.subject_id === subject.id || entry.subject.toLowerCase() === subject.name.toLowerCase())) return;
    draft.subjects = [...draft.subjects, { subject_id: subject.id, subject: subject.name, adaptation: null }];
    subjectChoice = "";
  };
  const markSubject = (name: string, adaptation: IepAdaptation | null) => {
    const rest = draft.subjects.filter((entry) => entry.subject !== name);
    const current = draft.subjects.find((entry) => entry.subject === name);
    draft.subjects = adaptation === null || !current ? rest : [...rest, { ...current, adaptation }];
  };
  const addNonAcademic = () => {
    const item = newNonAcademic.trim();
    if (!item || draft.non_academic.items.length >= LIMITS.IEP_PROGRAM_ITEMS_MAX || draft.non_academic.items.some((entry) => entry.item.toLowerCase() === item.toLowerCase())) return;
    draft.non_academic.items = [...draft.non_academic.items, { item, adaptation: null }];
    newNonAcademic = "";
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
    <Select id="program-subject-picker" label={IepProgramText.ADD_SUBJECT} options={subjectOptions} value={subjectChoice} onchange={addSubject} />
    <AdaptationTable id="program-subjects" legend={IepProgramFieldText.SUBJECT} column={IepProgramFieldText.SUBJECT} rows={subjectRows} onchange={markSubject} />
    <p class="sub">{IepProgramFieldText.NON_ACADEMIC}</p>
    <div class="custom-items">
      {#each draft.non_academic.items as item, index (index)}
        <div class="custom-item">
          <TextInput id="program-non-academic-{index}" label={IepProgramFieldText.ITEMS} hideLabel maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} bind:value={item.item} />
          <Select id="program-non-academic-adaptation-{index}" label={IepProgramFieldText.ADAPTATION} options={adaptationOptions} value={item.adaptation ?? ""} onchange={(value) => (item.adaptation = value === "" ? null : (value as IepAdaptation))} />
          <IconButton label="{IepProgramText.REMOVE_NON_ACADEMIC} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.non_academic.items.splice(index, 1)} />
        </div>
      {/each}
    </div>
    <div class="add-custom">
      <TextInput id="program-add-non-academic" label={IepProgramText.ADD_NON_ACADEMIC} placeholder={IepProgramText.NON_ACADEMIC_PLACEHOLDER} maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} bind:value={newNonAcademic} />
      <Button label={IepProgramText.ADD} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} leading={Plus} disabled={!newNonAcademic.trim() || draft.non_academic.items.length >= LIMITS.IEP_PROGRAM_ITEMS_MAX} onclick={addNonAcademic} />
    </div>
    <AmountInput id="program-duration" label={IepProgramFieldText.DURATION} value={draft.non_academic.duration} onchange={(value) => (draft.non_academic.duration = value === IepByTimetable.TIMETABLE ? null : value)} />
    <RateInput id="program-frequency" label={IepProgramFieldText.FREQUENCY} value={draft.non_academic.frequency} onchange={(value) => (draft.non_academic.frequency = value === IepByTimetable.TIMETABLE ? null : value)} />
    <TextInput id="program-location" label={IepProgramFieldText.LOCATION} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={draft.non_academic.location} />
    <div class="panels">
      {#each lists as list (list.key)}
        <ChecklistPanel id="program-accommodation-{list.key}" legend={list.legend} options={[]} values={draft.accommodations[list.key]} onchange={(values) => (draft.accommodations[list.key] = values)} allowCustom addLabel={IepProgramText.ADD_ACCOMMODATION} placeholder={IepProgramText.ACCOMMODATION_PLACEHOLDER} removeLabel={IepProgramText.REMOVE_ACCOMMODATION} />
      {/each}
    </div>
  </div>
{/snippet}

<ProgramSectionCard state={programState} section={IepProgramSection.SERVICES} {view} {edit} />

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

  .add-custom {
    display: flex;
    align-items: end;
    gap: var(--space-3);
    max-width: 34rem;
  }

  .add-custom :global(.field) {
    flex: 1;
  }

  .custom-items {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .custom-item {
    display: grid;
    grid-template-columns: minmax(12rem, 1fr) minmax(12rem, 0.7fr) auto;
    align-items: end;
    gap: var(--space-3);
  }

  @media (max-width: 40rem) {
    .add-custom,
    .custom-item {
      display: flex;
      flex-direction: column;
      align-items: stretch;
    }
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
