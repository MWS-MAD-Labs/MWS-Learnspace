<script lang="ts">
  import { Button, Checkbox, CheckboxGroup, TextInput } from "#lib/components/ui/index.ts";
  import { FamilyPortalText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, InputType } from "#lib/constants/ui.ts";
  import type { GuardianPortalState } from "#lib/stores/guardian-portal.svelte.ts";
  import { PORTAL_DAY_OPTIONS } from "#lib/utils/guardian-portal.ts";

  let { state }: { state: GuardianPortalState } = $props();

  const form = $derived(state.form);
</script>

{#if form}
  <form
    class="form"
    onsubmit={(event) => {
      event.preventDefault();
      void state.save();
    }}
  >
    <section class="block">
      <Checkbox id="portal-open" label={FamilyPortalText.OPEN_LABEL} checked={form.open} onchange={(checked) => state.setOpen(checked)} />
      <p class="hint">{FamilyPortalText.OPEN_HINT}</p>
    </section>

    <section class="block">
      <CheckboxGroup id="portal-days" legend={FamilyPortalText.DAYS_LEGEND} options={PORTAL_DAY_OPTIONS} values={form.days} error={state.visibleErrors.days} onchange={(days) => state.setDays(days)} />
      <div class="pair">
        <TextInput id="portal-opens" label={FamilyPortalText.OPENS_LABEL} type={InputType.TIME} value={form.opens} error={state.visibleErrors.opens} oninput={(value) => state.setOpens(value)} />
        <TextInput id="portal-closes" label={FamilyPortalText.CLOSES_LABEL} type={InputType.TIME} value={form.closes} error={state.visibleErrors.closes} oninput={(value) => state.setCloses(value)} />
      </div>
      <p class="hint">{FamilyPortalText.HOURS_HINT}</p>
    </section>

    <section class="block">
      <div class="pair">
        <TextInput
          id="portal-report-days"
          label={FamilyPortalText.REPORT_DAYS_LABEL}
          type={InputType.NUMBER}
          min={LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MIN}
          max={LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MAX}
          disabled={form.noLimit}
          value={form.reportDays}
          error={state.visibleErrors.reportDays}
          oninput={(value) => state.setReportDays(value)}
        />
        <div class="aside"><Checkbox id="portal-no-limit" label={FamilyPortalText.NO_LIMIT} checked={form.noLimit} onchange={(checked) => state.setNoLimit(checked)} /></div>
      </div>
      <p class="hint">{FamilyPortalText.REPORT_DAYS_HINT}</p>
      <div class="pair">
        <TextInput
          id="portal-session-hours"
          label={FamilyPortalText.SESSION_LABEL}
          type={InputType.NUMBER}
          min={LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MIN}
          max={LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX}
          value={form.sessionHours}
          error={state.visibleErrors.sessionHours}
          oninput={(value) => state.setSessionHours(value)}
        />
      </div>
      <p class="hint">{FamilyPortalText.SESSION_HINT}</p>
    </section>

    {#if state.refusal}
      <p class="refusal" role="alert">{state.refusal}</p>
    {/if}
    <div><Button label={FamilyPortalText.SAVE} type={ButtonType.SUBMIT} loading={state.saving} disabled={!state.canSave} /></div>
  </form>
{/if}

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    max-width: 36rem;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
    align-items: end;

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .aside {
    padding-bottom: var(--space-2);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
