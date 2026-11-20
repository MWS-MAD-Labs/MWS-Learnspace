<script lang="ts">
  import { GENDER_LABEL } from "#lib/constants/academic.ts";
  import { ClassText, InterventionDetailText } from "#lib/constants/copy.ts";
  import type { MtssIntervention } from "#lib/validation/mtss.ts";

  let { intervention }: { intervention: MtssIntervention } = $props();
  const student = $derived(intervention.student);
</script>

<dl class="facts">
  <div>
    <dt>{InterventionDetailText.NAME}</dt>
    <dd>{student.full_name}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.NIS}</dt>
    <dd>{student.nis ?? ClassText.EMPTY_VALUE}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.GRADE}</dt>
    <dd>{student.grade?.name ?? ClassText.EMPTY_VALUE}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.CLASS}</dt>
    <dd>{intervention.class?.name ?? ClassText.EMPTY_VALUE}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.GENDER}</dt>
    <dd>{GENDER_LABEL[student.gender]}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.SE_TEACHERS}</dt>
    <dd>
      {#each student.se_teachers as teacher (teacher.person_id)}
        <span class="line">{teacher.name}</span>
      {:else}
        {ClassText.EMPTY_VALUE}
      {/each}
    </dd>
  </div>
</dl>

<style lang="scss">
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(24rem, 100%), 1fr));
    gap: var(--space-2) var(--space-8);
    margin: 0;
  }

  .facts > div {
    display: grid;
    grid-template-columns: 10rem minmax(0, 1fr);
    gap: var(--space-3);
    align-items: baseline;
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
  }

  .line {
    flex-basis: 100%;
  }
</style>
