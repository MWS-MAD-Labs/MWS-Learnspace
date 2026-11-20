<script lang="ts">
  import { Button, Dialog, InlineLoader, RadioGroup, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MtssInterventionAction } from "#lib/constants/api.ts";
  import { ButtonLabel, InterventionActionText, InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssNextStep, MtssOutcome, MtssPauseReason, OwnerPickColumn } from "#lib/constants/mtss.ts";
  import { ButtonType, ButtonVariant, type TableColumn } from "#lib/constants/ui.ts";
  import type { MtssInterventionActionsState } from "#lib/stores/mtss-intervention-actions.svelte.ts";
  import { NEXT_STEP_TEXT, OUTCOME_TEXT, PAUSE_REASON_LABEL } from "#lib/utils/mtss-action.ts";

  let { actions }: { actions: MtssInterventionActionsState } = $props();

  const reasons = Object.values(MtssPauseReason).map((reason) => ({ value: reason, label: PAUSE_REASON_LABEL[reason] }));
  const outcomes = Object.values(MtssOutcome).map((outcome) => ({ value: outcome, label: OUTCOME_TEXT[outcome] }));
  const nextSteps = Object.values(MtssNextStep).map((step) => ({ value: step, label: NEXT_STEP_TEXT[step] }));
  const columns: readonly TableColumn[] = [
    { key: OwnerPickColumn.PICK, label: "", accessibleLabel: InterventionActionText.OWNER, width: "3rem" },
    { key: OwnerPickColumn.NAME, label: InterventionActionText.OWNER_COLUMN_NAME },
    { key: OwnerPickColumn.EMAIL, label: InterventionActionText.OWNER_COLUMN_EMAIL },
  ];
</script>

<Dialog id="intervention-pause" title={InterventionActionText.PAUSE_TITLE} open={actions.open === MtssInterventionAction.PAUSE} onclose={() => actions.close()}>
  <form
    id="intervention-pause-fields"
    onsubmit={(event) => {
      event.preventDefault();
      void actions.save();
    }}
  >
    <RadioGroup id="intervention-pause-reason" legend={InterventionActionText.PAUSE_REASON} stacked required options={reasons} value={actions.pauseReason ?? undefined} onchange={(reason) => actions.setPauseReason(reason)} />
    {#if actions.refusal}<p class="refusal" role="alert">{actions.refusal}</p>{/if}
  </form>
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => actions.close()} />
    <Button label={InterventionActionText.PAUSE_SAVE} type={ButtonType.SUBMIT} form="intervention-pause-fields" loading={actions.saving} disabled={!actions.canSave} />
  {/snippet}
</Dialog>

<Dialog id="intervention-end" title={InterventionActionText.END_TITLE} open={actions.open === MtssInterventionAction.END} onclose={() => actions.close()}>
  <form
    id="intervention-end-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      void actions.save();
    }}
  >
    <RadioGroup id="intervention-end-outcome" legend={InterventionActionText.END_OUTCOME} stacked required options={outcomes} value={actions.outcome ?? undefined} onchange={(outcome) => actions.setOutcome(outcome)} />
    <RadioGroup id="intervention-end-next" legend={InterventionActionText.END_NEXT} stacked required options={nextSteps} value={actions.nextStep ?? undefined} onchange={(step) => actions.setNextStep(step)} />
    {#if actions.refusal}<p class="refusal" role="alert">{actions.refusal}</p>{/if}
  </form>
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => actions.close()} />
    <Button label={InterventionActionText.END_SAVE} type={ButtonType.SUBMIT} form="intervention-end-fields" loading={actions.saving} disabled={!actions.canSave} />
  {/snippet}
</Dialog>

<Dialog id="intervention-owner" title={InterventionActionText.OWNER_TITLE} open={actions.open === MtssInterventionAction.OWNER} onclose={() => actions.close()} wide>
  <form
    id="intervention-owner-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      void actions.save();
    }}
  >
    <SearchInput
      id="intervention-owner-search"
      label={InterventionActionText.OWNER_SEARCH}
      placeholder={InterventionActionText.OWNER_PLACEHOLDER}
      value={actions.query}
      maxlength={LIMITS.ROSTER_SEARCH_MAX}
      clearLabel={InterventionStepText.SEARCH_CLEAR}
      hideLabel={false}
      oninput={(value) => (actions.query = value)}
      onsubmit={() => actions.searchPeople()}
      onclear={() => actions.searchPeople("")}
    />
    {#if actions.peopleStatus === LoadStatus.LOADING}
      <InlineLoader label={InterventionActionText.OWNER_SEARCH} />
    {:else if actions.people.length === 0}
      <p class="muted">{InterventionActionText.OWNER_NONE}</p>
    {:else}
      <Table {columns} rows={actions.people} rowKey={(person) => person.person_id} caption={InterventionActionText.OWNER_CAPTION} stackOnMobile={false}>
        {#snippet cell(person, column)}
          {#if column.key === OwnerPickColumn.PICK}
            <input type="radio" name="intervention-owner" aria-label={person.name} checked={actions.chosen?.person_id === person.person_id} onchange={() => actions.choose(person)} />
          {:else if column.key === OwnerPickColumn.NAME}
            {person.name}
          {:else}
            {person.email}
          {/if}
        {/snippet}
      </Table>
    {/if}
    {#if actions.refusal}<p class="refusal" role="alert">{actions.refusal}</p>{/if}
  </form>
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => actions.close()} />
    <Button label={InterventionActionText.OWNER_SAVE} type={ButtonType.SUBMIT} form="intervention-owner-fields" loading={actions.saving} disabled={!actions.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  input[type="radio"] {
    accent-color: var(--color-primary);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: var(--space-3) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
