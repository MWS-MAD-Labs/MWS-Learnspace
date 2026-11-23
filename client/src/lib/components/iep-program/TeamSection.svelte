<script lang="ts">
  import { Button, Checkbox, Select, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection, IepTeamRole } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { TEAM_ROLE_LABEL } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.TEAM);
  const draft = $derived(state.draft as IepProgramContent["TEAM"]);
  const roles = Object.values(IepTeamRole).map((value) => ({ value, label: TEAM_ROLE_LABEL[value] }));
</script>

{#snippet view()}
  <dl class="read">
    <div><dt>{IepProgramFieldText.START_DATE}</dt><dd>{saved.start_date ?? ""}</dd></div>
  </dl>
  {#if saved.members.length === 0}
    <p class="muted">{IepProgramText.NOTHING_YET}</p>
  {:else}
    <ul class="rows">
      {#each saved.members as member, index (index)}
        <li>{TEAM_ROLE_LABEL[member.role]}: {member.name} ({member.initialed ? IepProgramFieldText.INITIALED : "-"})</li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#snippet edit()}
  <div class="stack">
    <TextInput id="program-start" type={InputType.DATE} label={IepProgramFieldText.START_DATE} value={draft.start_date ?? ""} oninput={(value) => (draft.start_date = value === "" ? null : value)} />
    <ul class="rows">
      {#each draft.members as member, index (index)}
        <li class="row">
          <div class="pair">
            <Select id="program-member-role-{index}" label={IepProgramFieldText.ROLE} options={roles} value={member.role} onchange={(value) => (member.role = value)} />
            <TextInput id="program-member-name-{index}" label={IepProgramFieldText.NAME} maxlength={LIMITS.IEP_PROGRAM_NAME_MAX} showCount bind:value={member.name} />
          </div>
          <Checkbox id="program-member-initial-{index}" label={IepProgramFieldText.INITIALED} checked={member.initialed} onchange={(checked) => (member.initialed = checked)} />
          <span class="remove"><Button label={IepProgramText.REMOVE} variant={ButtonVariant.GHOST} onclick={() => draft.members.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if draft.members.length < LIMITS.IEP_PROGRAM_TEAM_MAX}
      <Button label={IepProgramText.ADD} variant={ButtonVariant.OUTLINE} onclick={() => draft.members.push({ role: IepTeamRole.SE_TEACHER, name: "", initialed: false })} />
    {/if}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.TEAM} {view} {edit} />
