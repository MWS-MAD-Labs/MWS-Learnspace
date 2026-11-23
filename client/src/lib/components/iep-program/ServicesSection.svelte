<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, RadioGroup, Select, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepAdaptation, IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { ADAPTATION_LABEL } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ChoiceList from "./ChoiceList.svelte";
  import AddRow from "./AddRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.SERVICES);
  const draft = $derived(state.draft as IepProgramContent["SERVICES"]);
  const adaptations = Object.values(IepAdaptation).map((value) => ({ value, label: ADAPTATION_LABEL[value] }));
  const pick = (kind: IepCatalogKind, held: readonly string[]) => state.options(kind, held).map((option) => ({ value: option.value, label: option.label }));
  const subjects = $derived(pick(IepCatalogKind.SUBJECT, draft?.subjects.map((item) => item.subject) ?? []));
  const services = $derived(pick(IepCatalogKind.NON_ACADEMIC_SERVICE, draft?.non_academic.items.map((item) => item.item) ?? []));
  const freeSubject = $derived(subjects.find((option) => !draft.subjects.some((item) => item.subject.toLowerCase() === option.value.toLowerCase()))?.value);
  const freeService = $derived(services.find((option) => !draft.non_academic.items.some((item) => item.item.toLowerCase() === option.value.toLowerCase()))?.value);
  const lists = [
    { key: "instructional", kind: IepCatalogKind.ACCOMMODATION_INSTRUCTIONAL, legend: IepProgramFieldText.INSTRUCTIONAL },
    { key: "environment", kind: IepCatalogKind.ACCOMMODATION_ENVIRONMENT, legend: IepProgramFieldText.ENVIRONMENT },
    { key: "assessment", kind: IepCatalogKind.ACCOMMODATION_ASSESSMENT, legend: IepProgramFieldText.ASSESSMENT },
  ] as const;
</script>

{#snippet view()}
  <div class="stack">
    <p class="sub">{IepProgramFieldText.SUBJECT}</p>
    {#if saved.subjects.length === 0}<p class="muted">{IepProgramText.NOTHING_YET}</p>{/if}
    <ul class="rows">
      {#each saved.subjects as item (item.subject)}
        <li>{item.subject}{item.adaptation ? `: ${ADAPTATION_LABEL[item.adaptation]}` : ""}</li>
      {/each}
    </ul>
    <p class="sub">{IepProgramFieldText.NON_ACADEMIC}</p>
    {#if saved.non_academic.duration || saved.non_academic.frequency || saved.non_academic.location}
      <dl class="read">
        <div><dt>{IepProgramFieldText.DURATION}</dt><dd>{saved.non_academic.duration}</dd></div>
        <div><dt>{IepProgramFieldText.FREQUENCY}</dt><dd>{saved.non_academic.frequency}</dd></div>
        <div><dt>{IepProgramFieldText.LOCATION}</dt><dd>{saved.non_academic.location}</dd></div>
      </dl>
    {:else if saved.non_academic.items.length === 0}
      <p class="muted">{IepProgramText.NOTHING_YET}</p>
    {/if}
    <ul class="rows">
      {#each saved.non_academic.items as item (item.item)}
        <li>{item.item}{item.adaptation ? `: ${ADAPTATION_LABEL[item.adaptation]}` : ""}</li>
      {/each}
    </ul>
    {#each lists as list (list.key)}
      <p class="sub">{list.legend}</p>
      {#if saved.accommodations[list.key].length === 0}<p class="muted">{IepProgramText.NOTHING_YET}</p>{/if}
      <ul class="rows">
        {#each saved.accommodations[list.key] as label (label)}<li>{label}</li>{/each}
      </ul>
    {/each}
  </div>
{/snippet}

{#snippet edit()}
  <div class="stack">
    <p class="sub">{IepProgramFieldText.SUBJECT}</p>
    <ul class="rows">
      {#each draft.subjects as item, index (index)}
        <li class="row">
          <Select id="program-subject-{index}" label={IepProgramFieldText.SUBJECT} options={subjects} value={item.subject} onchange={(value) => (item.subject = value)} />
          <RadioGroup id="program-subject-adaptation-{index}" legend={IepProgramFieldText.ADAPTATION} options={adaptations} value={item.adaptation ?? undefined} onchange={(value) => (item.adaptation = value)} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.subjects.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if freeSubject !== undefined && draft.subjects.length < LIMITS.IEP_PROGRAM_SUBJECTS_MAX}
      <AddRow label={IepProgramText.ADD} onclick={() => draft.subjects.push({ subject: freeSubject, adaptation: null })} />
    {/if}
    <p class="sub">{IepProgramFieldText.NON_ACADEMIC}</p>
    <div class="pair">
      <TextInput id="program-duration" label={IepProgramFieldText.DURATION} maxlength={LIMITS.IEP_PROGRAM_SHORT_MAX} showCount bind:value={draft.non_academic.duration} />
      <TextInput id="program-frequency" label={IepProgramFieldText.FREQUENCY} maxlength={LIMITS.IEP_PROGRAM_SHORT_MAX} showCount bind:value={draft.non_academic.frequency} />
    </div>
    <TextInput id="program-location" label={IepProgramFieldText.LOCATION} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={draft.non_academic.location} />
    <ul class="rows">
      {#each draft.non_academic.items as item, index (index)}
        <li class="row">
          <Select id="program-service-{index}" label={IepProgramFieldText.ITEMS} options={services} value={item.item} onchange={(value) => (item.item = value)} />
          <RadioGroup id="program-service-adaptation-{index}" legend={IepProgramFieldText.ADAPTATION} options={adaptations} value={item.adaptation ?? undefined} onchange={(value) => (item.adaptation = value)} />
          <span class="remove"><IconButton label={IepProgramText.REMOVE} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.non_academic.items.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if freeService !== undefined && draft.non_academic.items.length < LIMITS.IEP_PROGRAM_ITEMS_MAX}
      <AddRow label={IepProgramText.ADD} onclick={() => draft.non_academic.items.push({ item: freeService, adaptation: null })} />
    {/if}
    {#each lists as list (list.key)}
      <ChoiceList id="program-accommodation-{list.key}" legend={list.legend} options={state.options(list.kind, draft.accommodations[list.key])} values={draft.accommodations[list.key]} onchange={(values) => (draft.accommodations[list.key] = values)} />
    {/each}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.SERVICES} {view} {edit} />
