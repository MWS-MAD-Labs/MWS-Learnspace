<script lang="ts">
  import { onMount } from "svelte";
  import FamilyPortalForm from "#lib/components/family-portal/FamilyPortalForm.svelte";
  import FamilyPortalSummary from "#lib/components/family-portal/FamilyPortalSummary.svelte";
  import { EmptyState, ErrorState, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, FamilyPortalText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { GuardianPortalState } from "#lib/stores/guardian-portal.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { lastChanged } from "#lib/utils/guardian-portal.ts";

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
    <p class="intro">{FamilyPortalText.INTRO}</p>
    {#if canManage}
      <FamilyPortalForm {state} />
    {:else}
      <FamilyPortalSummary {state} />
    {/if}
    <p class="changed">{lastChanged(state.portal)}</p>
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
    gap: var(--space-4);
  }

  .intro,
  .changed {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
