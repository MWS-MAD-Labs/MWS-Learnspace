<script lang="ts">
  import { Avatar, Badge, CollapsibleGroup, ListPopover } from "#lib/components/ui/index.ts";
  import { HOMEROOM_BADGE, MidReportText, YOURS_LABEL } from "#lib/constants/class-report.ts";
  import { classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { defaultOpenGroups, reportGroups, visibleWriters } from "#lib/utils/class-report.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { midActivityItems, midActivityProgress, midSectionId, midWrittenSentence, writerInitials } from "#lib/utils/mid-report.ts";
  import type { MidOverview, MidReport } from "#lib/validation/mid-report.ts";

  // The activities of the semester by pillar: a card for each with who writes it, how far the class is, and the way to where it is written, in the report of a student.
  let { classId, semesterId, pillars, overview }: { classId: string; semesterId: string; pillars: MidReport["pillars"]; overview: MidOverview } = $props();

  const href = (studentId: string, subjectId: string) => `${classMidReportStudentRoute(classId, studentId, semesterId)}#${midSectionId(subjectId)}`;
  const groups = $derived(reportGroups(midActivityItems(pillars), (item) => item.can_write, (item) => item.pillar));
  // What is folded: set by the person; until they choose, the first view of the groups.
  let folded = $state<Record<string, boolean>>({});
  const openOf = (key: string) => folded[key] ?? defaultOpenGroups(groups)[key] ?? true;
  const share = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * 100));
</script>

<p class="hint">{MidReportText.ACTIVITIES_HINT}</p>
{#each groups as group (group.key)}
  <CollapsibleGroup id="activities-{group.key}" title={group.label} count={group.items.length} open={openOf(group.key)} ontoggle={(next) => (folded[group.key] = next)}>
  <ul class="cards">
    {#each group.items as activity (activity.subject.id)}
      {@const names = visibleWriters(activity.writers)}
      {@const progress = midActivityProgress(overview, activity.subject.id)}
      <li class="card" class:mine={activity.can_write}>
        <div class="top">
          <h4>{activity.subject.name}</h4>
          <span class="badges">
            {#if activity.can_write}<Badge label={YOURS_LABEL} tone={BadgeTone.INFO} />{/if}
            {#if activity.homeroom_held}<Badge label={HOMEROOM_BADGE} tone={BadgeTone.NEUTRAL} />{/if}
          </span>
        </div>
        <div class="writers">
          <span class="sub">{MidReportText.WRITTEN_BY}</span>
          <ul class="chips">
            {#each names.shown as writer (writer.person_id)}
              <li class="chip"><Avatar text={writerInitials(writer.name)} />{writer.name}</li>
            {/each}
            {#if names.rest.length > 0}
              <li><ListPopover id="writers-{activity.subject.id}" label="+{names.rest.length}" dialogLabel="{MidReportText.WRITTEN_BY}: {activity.subject.name}" groups={[{ items: activity.writers.map((writer) => ({ label: writer.name })) }]} /></li>
            {/if}
          </ul>
        </div>
        <div class="progress">
          <span class="sub">{midWrittenSentence(progress.done, progress.total)}</span>
          <span class="bar" aria-hidden="true">
            <span class="done" style:width="{share(progress.done, progress.total)}%"></span>
            <span class="partial" style:width="{share(progress.partial, progress.total)}%"></span>
          </span>
        </div>
        <!-- Only who writes the activity is led to where it is written. -->
        {#if activity.can_write && progress.openStudentId}
          <a class="go" href={href(progress.openStudentId, activity.subject.id)}>{progress.done === progress.total ? MidReportText.OPEN_STUDENT : MidReportText.WRITE_IN_STUDENT}</a>
        {/if}
      </li>
    {/each}
  </ul>
  </CollapsibleGroup>
{/each}

<style lang="scss">
  .hint,
  .sub {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }


  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);

    h4 {
      margin: 0;
      font-size: var(--text-md);
      font-weight: 700;
    }
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: flex-start;
    justify-content: space-between;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  // A subject the person writes stands out: an accent on its edge and a soft ground.
  .mine {
    border-inline-start: 4px solid var(--color-primary);
    background: var(--color-primary-soft);
  }

  .writers,
  .progress {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-3) var(--space-1) var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
  }

  .chip :global(.avatar) {
    width: 1.5rem;
    height: 1.5rem;
  }

  .bar {
    display: flex;
    height: 0.375rem;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-accent);
  }

  .done {
    background: var(--color-success);
  }

  .partial {
    background: var(--color-warning);
  }

  .go {
    margin-top: auto;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
</style>
