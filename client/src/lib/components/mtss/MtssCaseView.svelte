<script lang="ts">
  import { Badge, Button, Card } from "#lib/components/ui/index.ts";
  import { MtssText } from "#lib/constants/copy.ts";
  import { MtssTeamRole } from "#lib/constants/mtss.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssCaseState } from "#lib/stores/mtss-case.svelte.ts";
  import { AREA_LABEL, OUTCOME_LABEL, OUTCOME_TONE, STATUS_LABEL, STATUS_TONE, TIER_LABEL } from "#lib/utils/mtss.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { mtss }: { mtss: MtssCaseState } = $props();

  const item = $derived(mtss.item);
  const members = $derived(item ? item.team.filter((member) => member.role === MtssTeamRole.MEMBER) : []);
</script>

{#if item}
  <div class="view">
    <Card>
      <div class="head">
        <div>
          <p class="number">{item.case_number}</p>
          <h2>{item.student.full_name}</h2>
          <p class="muted">{item.student.class?.name ?? ""}</p>
        </div>
        <div class="badges">
          <Badge label={STATUS_LABEL[item.status]} tone={STATUS_TONE[item.status]} />
          <Badge label={item.tier ? TIER_LABEL[item.tier] : MtssText.NO_TIER} />
        </div>
      </div>
      <div class="actions">
        {#if item.can_edit}
          <Button label={MtssText.EDIT_CASE} variant={ButtonVariant.OUTLINE} onclick={() => mtss.openEdit()} />
        {/if}
        {#if item.can_manage}
          <Button label={MtssText.CHANGE_LEAD} variant={ButtonVariant.OUTLINE} onclick={() => mtss.openLead()} />
        {/if}
        {#if item.can_team}
          <Button label={MtssText.EDIT_TEAM} variant={ButtonVariant.OUTLINE} onclick={() => mtss.openTeam()} />
        {/if}
      </div>
    </Card>

    <Card>
      <dl class="facts">
        <div>
          <dt>{MtssText.AREAS_LABEL}</dt>
          <dd>{item.areas.map((area) => AREA_LABEL[area]).join(" ")}</dd>
        </div>
        <div>
          <dt>{MtssText.LEAD_LABEL}</dt>
          <dd>{item.lead.name}</dd>
        </div>
        <div>
          <dt>{MtssText.COLUMN_OPENED}</dt>
          <dd>{shortDateLabel(item.opened_at.slice(0, 10))}</dd>
        </div>
      </dl>
      <section>
        <h3>{MtssText.CONCERN_LABEL}</h3>
        <p class="text">{item.concern}</p>
      </section>
      <section>
        <h3>{MtssText.STRENGTHS_LABEL}</h3>
        <p class="text">{item.strengths}</p>
      </section>
      {#if item.student_voice}
        <section>
          <h3>{MtssText.VOICE_LABEL}</h3>
          <p class="text">{item.student_voice}</p>
        </section>
      {/if}
      {#if item.family_input}
        <section>
          <h3>{MtssText.FAMILY_LABEL}</h3>
          <p class="text">{item.family_input}</p>
        </section>
      {/if}
    </Card>

    <Card>
      {#snippet header()}
        <h2>{MtssText.TEAM_TITLE}</h2>
      {/snippet}
      <ul class="team">
        <li>{item.lead.name} <Badge label={MtssText.LEAD_LABEL} /></li>
        {#each members as member (member.person_id)}
          <li>{member.name}</li>
        {/each}
      </ul>
    </Card>

    {#if item.safety}
      <Card>
        {#snippet header()}
          <h2>{MtssText.SAFETY_RESULT}</h2>
        {/snippet}
        <div class="safety">
          <Badge label={OUTCOME_LABEL[item.safety.outcome]} tone={OUTCOME_TONE[item.safety.outcome]} />
          {#if item.safety.pathway_reference}
            <p class="muted">{MtssText.PATHWAY_LABEL}: {item.safety.pathway_reference}</p>
          {/if}
          <p class="muted">{MtssText.SAFETY_BY}: {item.safety.completed_by.name}, {shortDateLabel(item.safety.completed_at.slice(0, 10))}</p>
        </div>
      </Card>
    {/if}
  </div>
{/if}

<style lang="scss">
  .view {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    max-width: 48rem;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .number {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  h3 {
    margin: 0 0 var(--space-1);
    font-size: var(--text-base);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--space-2);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-3);
  }

  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: var(--space-3);
    margin: 0 0 var(--space-4);

    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }

    dd {
      margin: 0;
      font-weight: 500;
    }
  }

  section + section {
    margin-top: var(--space-4);
  }

  .text {
    margin: 0;
    white-space: pre-wrap;
  }

  .team {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .safety {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
  }
</style>
