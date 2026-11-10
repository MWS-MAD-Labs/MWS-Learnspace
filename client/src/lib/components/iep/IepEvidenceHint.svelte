<script lang="ts">
  import { IepGoalListText } from "#lib/constants/copy.ts";
  import { iepEvidenceRoute } from "#lib/constants/routes.ts";

  let { studentId }: { studentId: string } = $props();
</script>

<p class="hint" role="status">
  <span>{IepGoalListText.WRITE_EVIDENCE_HINT}</span>
  <a href={iepEvidenceRoute(studentId)}>{IepGoalListText.WRITE_EVIDENCE}</a>
</p>

<style lang="scss">
  .hint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
    font-size: var(--text-sm);
  }

  a {
    color: var(--color-text);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
