<script lang="ts">
  import { TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { TEAM_ROLE_LABEL } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.TEAM);
  const team = $derived(state.program!.profile.team);
  const draft = $derived(state.draft as IepProgramContent["TEAM"]);
  const RELATION = { FATHER: "Father", MOTHER: "Mother", GUARDIAN: "Guardian" } as const;
</script>

{#snippet view()}
  <dl class="read">
    <div><dt>{IepProgramFieldText.START_DATE}</dt><dd>{saved.start_date ?? IepProgramText.NOTHING_YET}</dd></div>
  </dl>
  <table class="team">
    <thead>
      <tr><th scope="col">{IepProgramFieldText.ROLE}</th><th scope="col">{IepProgramFieldText.NAME}</th></tr>
    </thead>
    <tbody>
      {#each team as member, index (index)}
        <tr>
          <th scope="row">{TEAM_ROLE_LABEL[member.role]}</th>
          <td>{#if member.name}{member.name}{#if member.relationship}<span class="muted note">({RELATION[member.relationship]})</span>{/if}{:else}<span class="muted">{IepProgramText.NOT_ASSIGNED}</span>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="muted">{IepProgramText.FROM_CENTRAL}.</p>
{/snippet}

{#snippet edit()}
  <TextInput id="program-start" type={InputType.DATE} label={IepProgramFieldText.START_DATE} value={draft.start_date ?? ""} oninput={(value) => (draft.start_date = value === "" ? null : value)} />
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.TEAM} {view} {edit} />

<style lang="scss">
  .team {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);

    th,
    td {
      padding: var(--space-2) 0;
      border-top: 1px solid var(--color-border-subtle);
      text-align: left;
    }

    thead th {
      border-top: 0;
      color: var(--color-text-muted);
      font-weight: 600;
    }

    .note {
      margin-inline-start: var(--space-2);
    }

    tbody th {
      width: 12rem;
      font-weight: 600;
    }
  }
</style>
