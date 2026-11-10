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

<section class="hero" aria-labelledby="iep-this-week">
  <div class="text">
    <h2 id="iep-this-week">{IepOverviewText.THIS_WEEK}</h2>
    <p class="week">{weekLabel(week)}</p>
  </div>
  <Badge label={EVIDENCE_STATE_LABEL[state]} tone={EVIDENCE_STATE_TONE[state]} />
  <div class="links">
    {#if submitted}
      <a class="main" {href}>{IepOverviewText.VIEW_THIS_WEEK}</a>
    {:else if canWrite}
      <a class="main" {href}>{IepOverviewText.WRITE_THIS_WEEK}</a>
    {/if}
    <a class="plain" {href}>{IepOverviewText.SEE_ALL_WEEKS}</a>
  </div>
</section>

<style lang="scss">
  .hero {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3) var(--space-4);
    padding: var(--space-5, var(--space-4));
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 12rem;
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    color: var(--color-primary);
    font-family: var(--font-heading);
    font-size: var(--text-md);
    font-weight: 700;
  }

  .week {
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    font-weight: 700;
    line-height: 1.3;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
  }

  .main {
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-primary);
    color: var(--color-text-inverse);
    font-weight: 700;
    text-decoration: none;
  }

  .main:hover {
    background: var(--color-primary-hover);
  }

  .plain {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
