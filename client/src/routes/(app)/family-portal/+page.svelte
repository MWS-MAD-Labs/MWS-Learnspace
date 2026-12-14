<script lang="ts">
  import { onMount } from "svelte";
  import PortalPeriodDialog from "#lib/components/family-portal/PortalPeriodDialog.svelte";
  import PortalPeriodTable from "#lib/components/family-portal/PortalPeriodTable.svelte";
  import { EmptyState, ErrorState, InlineLoader, Page, PageHeader, Section, SegmentedControl, Select, Switch } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, FamilyPortalText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { GuardianPortalState } from "#lib/stores/guardian-portal.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { accessModeAbout, accessModeOptions, portalEyebrow, readingChoice, readingOptionsFor, sessionChoice, sessionOptionsFor, showsPeriods } from "#lib/utils/guardian-portal.ts";

  const permissions = $derived(session.user?.permissions ?? []);
  const allowed = $derived(permissions.includes(Permission.GUARDIAN_READ));
  const canManage = $derived(permissions.includes(Permission.GUARDIAN_MANAGE));
  const state = new GuardianPortalState();

  onMount(() => {
    if (allowed) void state.load();
  });
</script>

<Page>
  <PageHeader title={FamilyPortalText.TITLE} eyebrow={state.status === LoadStatus.OK && state.portal ? portalEyebrow(state.portal.is_open, state.portal.access_mode, state.periods) : undefined} />

  {#if !allowed || state.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if state.status === LoadStatus.OK && state.portal}
    <div class="card">
      <div class="about">
        <span class="name">{FamilyPortalText.PORTAL_LABEL}</span>
        <span class="muted">{FamilyPortalText.PORTAL_ABOUT}</span>
      </div>
      <Switch id="portal-open" label={FamilyPortalText.PORTAL_LABEL} stateLabel={state.portal.is_open ? FamilyPortalText.ON : FamilyPortalText.OFF} stateFirst checked={state.portal.is_open} disabled={!canManage || state.saving} onchange={(open) => state.setOpen(open)} />
    </div>

    <Section title={FamilyPortalText.OPENING_HEADING}>
      <div class="card mode">
        <SegmentedControl id="portal-mode" legend={FamilyPortalText.MODE_LEGEND} options={accessModeOptions(canManage && !state.saving)} value={state.portal.access_mode} onchange={(mode) => state.setMode(mode)} />
        <span class="muted">{accessModeAbout(state.portal.access_mode)}</span>
      </div>
    </Section>

    <Section title={FamilyPortalText.SIGN_IN_HEADING}>
      <div class="card selects">
        <Select id="portal-session" label={FamilyPortalText.SESSION_LABEL} options={sessionOptionsFor(state.portal.session_hours)} value={sessionChoice(state.portal.session_hours)} disabled={!canManage || state.saving} onchange={(value) => state.setSession(value)} />
        <Select id="portal-reading" label={FamilyPortalText.READING_LABEL} options={readingOptionsFor(state.portal.report_days)} value={readingChoice(state.portal.report_days)} disabled={!canManage || state.saving} onchange={(value) => state.setReading(value)} />
      </div>
    </Section>

    {#if showsPeriods(state.portal.access_mode)}
      <Section title={FamilyPortalText.PERIODS_HEADING} add={canManage && state.periods.length > 0 ? { label: FamilyPortalText.ADD_PERIOD, onclick: () => state.openAdd() } : undefined}>
        <PortalPeriodTable {state} {canManage} />
      </Section>
      <PortalPeriodDialog {state} />
    {/if}
  {:else if state.status === LoadStatus.UNAVAILABLE || state.status === LoadStatus.NOT_FOUND}
    <ErrorState title={FamilyPortalText.FAILED_TITLE} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={FamilyPortalText.LOADING} />
  {/if}
</Page>

<style lang="scss">
  .card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-5) var(--space-6);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);

    @include mobile {
      flex-direction: column;
      align-items: flex-start;
    }
  }

  .about {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .name {
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
  }

  .mode {
    justify-content: flex-start;
  }

  .selects {
    justify-content: flex-start;
    align-items: flex-start;
    gap: var(--space-6);

    > :global(*) {
      width: 15rem;

      @include mobile {
        width: 100%;
      }
    }
  }
</style>
