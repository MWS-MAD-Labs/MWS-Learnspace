<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import MtssCaseDialogs from "#lib/components/mtss/MtssCaseDialogs.svelte";
  import MtssCaseView from "#lib/components/mtss/MtssCaseView.svelte";
  import MtssDecisionPanel from "#lib/components/mtss/MtssDecisionPanel.svelte";
  import { EmptyState, ErrorState, IconLink, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, MtssText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MtssCaseState } from "#lib/stores/mtss-case.svelte.ts";
  import { MtssDecisionsState } from "#lib/stores/mtss-decisions.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const caseId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.MTSS_READ) ?? false);
  const mtss = new MtssCaseState();
  // A decision that is approved changes the case, so the case is read again after every change to a decision.
  const decisions = new MtssDecisionsState(() => mtss.item, () => mtss.refresh(), schoolToday);

  // Someone with no part in MTSS has no business here: this address goes home.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (!allowed) return;
    void mtss.load(caseId).then(() => decisions.load());
  });
</script>

{#if allowed}
  <section class="page">
    <PageHeader title={mtss.item?.case_number ?? MtssText.TITLE}>
      {#snippet eyebrow()}
        <IconLink href={Route.MTSS} label={MtssText.BACK_TO_CASES} icon={ArrowLeft} />
      {/snippet}
    </PageHeader>
    {#if mtss.status === LoadStatus.OK && mtss.item}
      <MtssCaseView {mtss} />
      <MtssDecisionPanel {mtss} {decisions} today={schoolToday()} />
      <MtssCaseDialogs {mtss} />
    {:else if mtss.status === LoadStatus.FORBIDDEN || mtss.status === LoadStatus.NOT_FOUND}
      <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
    {:else if mtss.status === LoadStatus.UNAVAILABLE}
      <ErrorState title={MtssText.CASE_FAILED} onretry={() => mtss.load(caseId)} />
    {:else}
      <InlineLoader label={MtssText.CASE_LOADING} />
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
