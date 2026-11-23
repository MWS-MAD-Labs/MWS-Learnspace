<script lang="ts">
  import { RadioGroup, Select, TextInput, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepNeedBasis, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { NEED_BASIS_LABEL } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.IDENTITY);
  const student = $derived(state.program!.student);
  const draft = $derived(state.draft as IepProgramContent["IDENTITY"]);
  const needOptions = Object.values(IepNeedBasis).map((value) => ({ value, label: NEED_BASIS_LABEL[value] }));
  const placements = $derived(state.options(IepCatalogKind.PLACEMENT, draft?.placement ? [draft.placement] : []).map((option) => ({ value: option.value, label: option.label })));
</script>

{#snippet view()}
  <dl class="read">
    <div><dt>{IepProgramFieldText.NAME}</dt><dd>{student.full_name}</dd></div>
    <div><dt>{IepProgramFieldText.NIS}</dt><dd>{student.nis ?? ""}</dd></div>
    <div><dt>{IepProgramFieldText.NEED_BASIS}</dt><dd>{saved.need_basis ? NEED_BASIS_LABEL[saved.need_basis] : IepProgramText.NOTHING_YET}</dd></div>
    <div><dt>{IepProgramFieldText.BIRTH_DATE}</dt><dd>{saved.birth_date ?? ""}</dd></div>
    <div><dt>{IepProgramFieldText.ADDRESS}</dt><dd>{saved.address}</dd></div>
    <div><dt>{IepProgramFieldText.PHONE}</dt><dd>{saved.phone}</dd></div>
    <div><dt>{IepProgramFieldText.PLACEMENT}</dt><dd>{saved.placement ?? ""}</dd></div>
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
    <div class="pair">
      <TextInput id="program-birth" type={InputType.DATE} label={IepProgramFieldText.BIRTH_DATE} value={draft.birth_date ?? ""} oninput={(value) => (draft.birth_date = value === "" ? null : value)} />
      <TextInput id="program-phone" label={IepProgramFieldText.PHONE} maxlength={LIMITS.IEP_PROGRAM_SHORT_MAX} showCount bind:value={draft.phone} />
    </div>
    <Textarea id="program-address" label={IepProgramFieldText.ADDRESS} rows={2} maxlength={LIMITS.IEP_PROGRAM_ADDRESS_MAX} bind:value={draft.address} />
    <Select id="program-placement" label={IepProgramFieldText.PLACEMENT} options={placements} value={draft.placement ?? undefined} onchange={(value) => (draft.placement = value)} />
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.IDENTITY} {view} {edit} />
