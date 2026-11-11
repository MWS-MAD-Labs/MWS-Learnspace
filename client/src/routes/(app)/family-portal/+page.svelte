<script lang="ts">
  import { onMount } from "svelte";
  import PortalPeriodDialog from "#lib/components/family-portal/PortalPeriodDialog.svelte";
  import PortalPeriodTable from "#lib/components/family-portal/PortalPeriodTable.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, PageHeader, Select, Switch } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, FamilyPortalText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { GuardianPortalState } from "#lib/stores/guardian-portal.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { readingChoice, readingOptionsFor, sessionChoice, sessionOptionsFor } from "#lib/utils/guardian-portal.ts";

  const permissions = $derived(session.user?.permissions ?? []);
  const allowed = $derived(permissions.includes(Permission.GUARDIAN_READ));
  const canManage = $derived(permissions.includes(Permission.GUARDIAN_MANAGE));
  const state = new GuardianPortalState();

  onMount(() => {
    if (allowed) void state.load();
  });
</script>

<section class="page">
  <PageHeader title={FamilyPortalText.TITLE} />

  {#if !allowed || state.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if state.status === LoadStatus.OK && state.portal}
    <div class="block">
      <Switch id="portal-open" label={FamilyPortalText.PORTAL_LABEL} stateLabel={state.portal.is_open ? FamilyPortalText.ON : FamilyPortalText.OFF} checked={state.portal.is_open} disabled={!canManage || state.saving} onchange={(open) => state.setOpen(open)} />
    </div>

    <div class="block">
      <h2>{FamilyPortalText.SIGN_IN_HEADING}</h2>
      <div class="selects">
        <Select id="portal-session" label={FamilyPortalText.SESSION_LABEL} options={sessionOptionsFor(state.portal.session_hours)} value={sessionChoice(state.portal.session_hours)} disabled={!canManage || state.saving} onchange={(value) => state.setSession(value)} />
        <Select id="portal-reading" label={FamilyPortalText.READING_LABEL} options={readingOptionsFor(state.portal.report_days)} value={readingChoice(state.portal.report_days)} disabled={!canManage || state.saving} onchange={(value) => state.setReading(value)} />
      </div>
    </div>

    <div class="block">
      <div class="heading">
        <h2>{FamilyPortalText.PERIODS_HEADING}</h2>
        {#if canManage && state.periods.length > 0}<Button label={FamilyPortalText.ADD_PERIOD} onclick={() => state.openAdd()} />{/if}
      </div>
      <PortalPeriodTable {state} {canManage} />
    </div>
    <PortalPeriodDialog {state} />
  {:else if state.status === LoadStatus.UNAVAILABLE || state.status === LoadStatus.NOT_FOUND}
    <ErrorState title={FamilyPortalText.FAILED_TITLE} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={FamilyPortalText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .selects {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 16rem));
    gap: var(--space-4);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
