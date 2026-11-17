<script lang="ts">
  import { X } from "@lucide/svelte";
  import { Button, Dialog, IconButton, InlineLoader, MultiSelect, SearchInput, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ButtonLabel, MtssText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { MtssCaseState } from "#lib/stores/mtss-case.svelte.ts";
  import { areaOptions } from "#lib/utils/mtss.ts";

  let { mtss }: { mtss: MtssCaseState } = $props();

  const edit = $derived(mtss.edit);
  const errors = $derived(mtss.touched ? mtss.editErrors : {});
  const peopleLeft = $derived(mtss.teamPicker.people.filter((person) => person.person_id !== mtss.item?.lead.person_id && !mtss.team.some((member) => member.person_id === person.person_id)));
</script>

<Dialog id="mtss-case-edit" title={MtssText.EDIT_CASE_TITLE} open={edit !== null} onclose={() => mtss.closeEdit()}>
  {#if edit}
    <form
      id="mtss-case-edit-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        mtss.saveEdit();
      }}
    >
      <MultiSelect id="mtss-edit-areas" label={MtssText.AREAS_LABEL} options={areaOptions} values={edit.areas} max={LIMITS.MTSS_CASE_AREAS_MAX} error={errors.areas} onchange={(values) => mtss.setEditAreas(values)} />
      <Textarea id="mtss-edit-concern" label={MtssText.CONCERN_LABEL} value={edit.concern} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} error={errors.concern} oninput={(value) => mtss.setEdit("concern", value)} />
      <Textarea id="mtss-edit-strengths" label={MtssText.STRENGTHS_LABEL} value={edit.strengths} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} error={errors.strengths} oninput={(value) => mtss.setEdit("strengths", value)} />
      <Textarea id="mtss-edit-voice" label={MtssText.VOICE_LABEL} value={edit.student_voice} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} oninput={(value) => mtss.setEdit("student_voice", value)} />
      <Textarea id="mtss-edit-family" label={MtssText.FAMILY_LABEL} value={edit.family_input} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} oninput={(value) => mtss.setEdit("family_input", value)} />
      {#if mtss.refusal}
        <p class="refusal" role="alert">{mtss.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => mtss.closeEdit()} />
    <Button label={MtssText.EDIT_CASE} type={ButtonType.SUBMIT} form="mtss-case-edit-fields" loading={mtss.saving} disabled={!mtss.canSaveEdit} />
  {/snippet}
</Dialog>

<Dialog id="mtss-case-lead" title={MtssText.CHANGE_LEAD_TITLE} open={mtss.leadOpen} onclose={() => mtss.closeLead()}>
  <div class="fields">
    <SearchInput
      id="mtss-lead-search"
      label={MtssText.LEAD_PERSON}
      placeholder={MtssText.STUDENT_SEARCH_PLACEHOLDER}
      value={mtss.leadPicker.query}
      maxlength={LIMITS.MTSS_SEARCH_MAX}
      clearLabel={MtssText.SEARCH_CLEAR}
      oninput={(value) => (mtss.leadPicker.query = value)}
      onsubmit={() => mtss.leadPicker.search()}
      onclear={() => mtss.leadPicker.clear()}
    />
    {#if mtss.leadPicker.status === LoadStatus.LOADING}
      <InlineLoader label={MtssText.LOADING} />
    {:else}
      <ul class="people">
        {#each mtss.leadPicker.people as person (person.person_id)}
          <li>
            <button type="button" class="person" class:chosen={mtss.chosenLead?.person_id === person.person_id} aria-pressed={mtss.chosenLead?.person_id === person.person_id} onclick={() => mtss.chooseLead(person)}>
              {person.name}
              <span class="email">{person.email}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if mtss.refusal}
      <p class="refusal" role="alert">{mtss.refusal}</p>
    {/if}
  </div>
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => mtss.closeLead()} />
    <Button label={MtssText.CHANGE_LEAD} loading={mtss.saving} disabled={!mtss.canSaveLead} onclick={() => mtss.saveLead()} />
  {/snippet}
</Dialog>

<Dialog id="mtss-case-team" title={MtssText.EDIT_TEAM_TITLE} open={mtss.teamOpen} onclose={() => mtss.closeTeam()}>
  <div class="fields">
    <p class="note">{MtssText.TEAM_HINT}</p>
    {#if mtss.team.length > 0}
      <ul class="people">
        {#each mtss.team as member (member.person_id)}
          <li class="member">
            {member.name}
            <IconButton label="{MtssText.TEAM_REMOVE}: {member.name}" icon={X} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => mtss.removeMember(member.person_id)} />
          </li>
        {/each}
      </ul>
    {/if}
    <SearchInput
      id="mtss-team-search"
      label={MtssText.TEAM_PERSON}
      placeholder={MtssText.STUDENT_SEARCH_PLACEHOLDER}
      value={mtss.teamPicker.query}
      maxlength={LIMITS.MTSS_SEARCH_MAX}
      clearLabel={MtssText.SEARCH_CLEAR}
      oninput={(value) => (mtss.teamPicker.query = value)}
      onsubmit={() => mtss.teamPicker.search()}
      onclear={() => mtss.teamPicker.clear()}
    />
    {#if mtss.teamPicker.status === LoadStatus.LOADING}
      <InlineLoader label={MtssText.LOADING} />
    {:else}
      <ul class="people">
        {#each peopleLeft as person (person.person_id)}
          <li>
            <button type="button" class="person" disabled={!mtss.canAddMember} onclick={() => mtss.addMember(person)}>
              {person.name}
              <span class="email">{person.email}</span>
              <span class="add">{MtssText.TEAM_ADD}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if mtss.refusal}
      <p class="refusal" role="alert">{mtss.refusal}</p>
    {/if}
  </div>
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => mtss.closeTeam()} />
    <Button label={MtssText.EDIT_TEAM} loading={mtss.saving} disabled={!mtss.canSaveTeam} onclick={() => mtss.saveTeam()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .people {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-height: 14rem;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .member {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .person {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover:not(:disabled),
    &:focus-visible {
      background: var(--color-surface-sunken);
    }

    &.chosen {
      border-color: var(--color-primary);
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  .email {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .add {
    margin-left: auto;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
