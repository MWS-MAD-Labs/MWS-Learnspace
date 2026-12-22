<script lang="ts">
  import { RadioGroup, Select } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepNeedBasis, IepProgramSection } from "#lib/constants/iep-program.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { GENDER_LABEL } from "#lib/constants/academic.ts";
  import { NEED_BASIS_LABEL, ageLabel, parentsLabel } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.IDENTITY);
  const student = $derived(state.program!.student);
  const profile = $derived(state.program!.profile);
  const draft = $derived(state.draft as IepProgramContent["IDENTITY"]);
  const needOptions = Object.values(IepNeedBasis).map((value) => ({ value, label: NEED_BASIS_LABEL[value] }));
  const placements = $derived(state.options(IepCatalogKind.PLACEMENT, draft?.placement ? [draft.placement] : []).map((option) => ({ value: option.value, label: option.label })));
</script>

{#snippet view()}
  <dl class="read">
    <div><dt>{IepProgramFieldText.NAME}</dt><dd>{student.full_name}</dd></div>
    <div><dt>{IepProgramFieldText.NIS}</dt><dd>{student.nis ?? ""}</dd></div>
    <div><dt>{IepProgramFieldText.GENDER}</dt><dd>{GENDER_LABEL[profile.gender]}</dd></div>
    <div>
      <dt>{IepProgramFieldText.BIRTH_DATE}</dt>
      <dd>{profile.birth_date ?? IepProgramText.NOT_ASSIGNED}{#if profile.age}<span class="muted note">({ageLabel(profile.age)})</span>{/if}</dd>
    </div>
    <div><dt>{IepProgramFieldText.PARENTS}</dt><dd>{profile.parents.length > 0 ? parentsLabel(profile.parents) : IepProgramText.NOT_ASSIGNED}</dd></div>
    <div><dt>{IepProgramFieldText.ADDRESS}</dt><dd>{profile.address ?? IepProgramText.NOT_ASSIGNED}</dd></div>
    <div><dt>{IepProgramFieldText.PHONE}</dt><dd>{profile.phone ?? IepProgramText.NOT_ASSIGNED}</dd></div>
    <div><dt>{IepProgramFieldText.NEED_BASIS}</dt><dd>{saved.need_basis ? NEED_BASIS_LABEL[saved.need_basis] : IepProgramText.NOTHING_YET}</dd></div>
    <div><dt>{IepProgramFieldText.PLACEMENT}</dt><dd>{saved.placement ?? IepProgramText.NOTHING_YET}</dd></div>
  </dl>
{/snippet}

{#snippet edit()}
  <div class="stack">
    <RadioGroup
      id="program-need-basis"
      legend={IepProgramFieldText.NEED_BASIS}
      stacked
      options={needOptions}
      value={draft.need_basis ?? undefined}
      onchange={(value) => (draft.need_basis = value)}
    />
    <Select id="program-placement" label={IepProgramFieldText.PLACEMENT} options={placements} value={draft.placement ?? undefined} onchange={(value) => (draft.placement = value)} />
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.IDENTITY} {view} {edit} />

<style lang="scss">
  .note {
    margin-inline-start: var(--space-2);
  }
</style>
