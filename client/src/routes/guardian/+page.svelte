<script lang="ts">
  import { onMount } from "svelte";
  import GuardianChildPicker from "#lib/components/guardian/GuardianChildPicker.svelte";
  import GuardianReportList from "#lib/components/guardian/GuardianReportList.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianReportsState } from "#lib/stores/guardian-reports.svelte.ts";
  import { guardianSession } from "#lib/stores/guardian-session.svelte.ts";
  import { childChoices } from "#lib/utils/guardian.ts";

  const state = new GuardianReportsState();
  const children = $derived(childChoices(guardianSession.me?.children ?? []));

  onMount(() => {
    void state.load();
  });
</script>

<section class="page">
  <header class="head">
    <h1>{GuardianText.REPORTS_TITLE}</h1>
    <span class="mark" aria-hidden="true"></span>
    <p>{GuardianText.REPORTS_INTRO}</p>
  </header>
  {#if children.length > 0}
    <GuardianChildPicker {children} selected={state.studentId} fresh={state.fresh} onselect={(id) => state.setChild(id)} />
  {/if}
  {#if state.status === LoadStatus.OK}
    {#if state.items.length === 0}
      <EmptyState title={GuardianText.NO_REPORTS_TITLE} message={GuardianText.NO_REPORTS_MESSAGE} />
    {:else}
      <GuardianReportList items={state.items} showChild={children.length > 1 && state.studentId === ""} />
    {/if}
  {:else if state.status === LoadStatus.LOADING}
    <InlineLoader label={GuardianText.CHECKING} />
  {:else}
    <ErrorState title={GuardianText.LOAD_FAILED_TITLE} message={GuardianText.LOAD_FAILED_MESSAGE} onretry={() => state.load()} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .mark {
    width: 2rem;
    height: 3px;
    border-radius: 2px;
    background: var(--sheet-gold);
  }

  h1 {
    margin: 0;
    font-size: var(--text-2xl);
  }

  p {
    margin: 0;
    color: var(--color-text-muted);
  }
</style>
