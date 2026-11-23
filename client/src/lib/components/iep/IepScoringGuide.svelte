<script lang="ts">
  import { IepEvidenceFormText } from "#lib/constants/copy.ts";
  import { SCORING_GUIDE } from "#lib/utils/iep-evidence.ts";
</script>

<section class="guide" aria-labelledby="scoring-guide-title">
  <h3 id="scoring-guide-title">{IepEvidenceFormText.SCORING_GUIDE_TITLE}</h3>
  <dl>
    {#each SCORING_GUIDE as level (level.score)}
      <div>
        <dt>{level.score} = {level.name}</dt>
        <dd>{level.meaning}</dd>
      </div>
    {/each}
  </dl>
</section>

<style lang="scss">
  .guide {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  h3 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  dl {
    @include iep-detail-list(12rem);

    dd {
      margin: 0;
      color: var(--color-primary);
      line-height: 1.5;
    }
  }
</style>
