<script lang="ts">
  import { onMount } from "svelte";
  import PortalPeriodDialog from "#lib/components/family-portal/PortalPeriodDialog.svelte";
  import PortalPeriodTable from "#lib/components/family-portal/PortalPeriodTable.svelte";
  import { EmptyState, ErrorState, InlineLoader, Page, PageHeader, Section, Select, Switch } from "#lib/components/ui/index.ts";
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

<Page>
  <PageHeader title={FamilyPortalText.TITLE} />

  {#if !allowed || state.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if state.status === LoadStatus.OK && state.portal}
    <div class="block">
      <Switch id="portal-open" label={FamilyPortalText.PORTAL_LABEL} stateLabel={state.portal.is_open ? FamilyPortalText.ON : FamilyPortalText.OFF} checked={state.portal.is_open} disabled={!canManage || state.saving} onchange={(open) => state.setOpen(open)} />
    </div>

    <Section title={FamilyPortalText.SIGN_IN_HEADING}>
      <div class="selects">
        <Select id="portal-session" label={FamilyPortalText.SESSION_LABEL} options={sessionOptionsFor(state.portal.session_hours)} value={sessionChoice(state.portal.session_hours)} disabled={!canManage || state.saving} onchange={(value) => state.setSession(value)} />
        <Select id="portal-reading" label={FamilyPortalText.READING_LABEL} options={readingOptionsFor(state.portal.report_days)} value={readingChoice(state.portal.report_days)} disabled={!canManage || state.saving} onchange={(value) => state.setReading(value)} />
      </div>
    </Section>

    <Section title={FamilyPortalText.PERIODS_HEADING} add={canManage && state.periods.length > 0 ? { label: FamilyPortalText.ADD_PERIOD, onclick: () => state.openAdd() } : undefined}>
      <PortalPeriodTable {state} {canManage} />
    </Section>
    <PortalPeriodDialog {state} />
  {:else if state.status === LoadStatus.UNAVAILABLE || state.status === LoadStatus.NOT_FOUND}
    <ErrorState title={FamilyPortalText.FAILED_TITLE} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={FamilyPortalText.LOADING} />
  {/if}
</Page>

<style lang="scss">

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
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
