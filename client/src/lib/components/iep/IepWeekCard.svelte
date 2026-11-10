<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepOverviewText } from "#lib/constants/copy.ts";
  import { IepEvidenceState } from "#lib/constants/iep.ts";
  import { iepEvidenceRoute } from "#lib/constants/routes.ts";
  import { EVIDENCE_STATE_LABEL, EVIDENCE_STATE_TONE, weekLabel } from "#lib/utils/iep-evidence.ts";

  type Props = { studentId: string; week: string; state: IepEvidenceState; canWrite: boolean };

  let { studentId, week, state, canWrite }: Props = $props();

  const href = $derived(iepEvidenceRoute(studentId));
  const submitted = $derived(state === IepEvidenceState.SUBMITTED);
</script>

<section class="card" aria-labelledby="iep-this-week">
  <h2 id="iep-this-week">{IepOverviewText.THIS_WEEK}</h2>
  <p class="line">
    <span>{weekLabel(week)}</span>
    <Badge label={EVIDENCE_STATE_LABEL[state]} tone={EVIDENCE_STATE_TONE[state]} />
  </p>
  <div class="links">
    {#if submitted}
      <a class="main" {href}>{IepOverviewText.VIEW_THIS_WEEK}</a>
    {:else if canWrite}
      <a class="main" {href}>{IepOverviewText.WRITE_THIS_WEEK}</a>
    {/if}
    <a {href}>{IepOverviewText.SEE_ALL_WEEKS}</a>
  </div>
</section>

<style lang="scss">
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    border-color: var(--color-primary);
    border-width: 2px;
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: var(--text-md);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
  }

  a {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .main {
    font-weight: 600;
  }
</style>
