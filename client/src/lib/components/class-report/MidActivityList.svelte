<script lang="ts">
  import { Avatar } from "#lib/components/ui/index.ts";
  import { MidReportText, PILLAR_LABEL } from "#lib/constants/class-report.ts";
  import { classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { midActivityProgress, midSectionId, midWrittenSentence, writerInitials } from "#lib/utils/mid-report.ts";
  import type { MidOverview, MidReport } from "#lib/validation/mid-report.ts";

  // The activities of the semester by pillar: a card for each with who writes it, how far the class is, and the way to where it is written, in the report of a student.
  let { classId, semesterId, pillars, overview }: { classId: string; semesterId: string; pillars: MidReport["pillars"]; overview: MidOverview } = $props();

  const href = (studentId: string, subjectId: string) => `${classMidReportStudentRoute(classId, studentId, semesterId)}#${midSectionId(subjectId)}`;
  const share = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * 100));
</script>

<p class="hint">{MidReportText.ACTIVITIES_HINT}</p>
{#each pillars as group (group.pillar)}
  <h3 class="pillar">{PILLAR_LABEL[group.pillar]}</h3>
  <ul class="cards">
    {#each group.activities as activity (activity.subject.id)}
      {@const progress = midActivityProgress(overview, activity.subject.id)}
      <li class="card">
        <h4>{activity.subject.name}</h4>
        <div class="writers">
          <span class="sub">{MidReportText.WRITTEN_BY}</span>
          <ul class="chips">
            {#each activity.writers as writer (writer.person_id)}
              <li class="chip"><Avatar text={writerInitials(writer.name)} />{writer.name}</li>
            {/each}
          </ul>
        </div>
        <div class="progress">
          <span class="sub">{midWrittenSentence(progress.done, progress.total)}</span>
          <span class="bar" aria-hidden="true">
            <span class="done" style:width="{share(progress.done, progress.total)}%"></span>
            <span class="partial" style:width="{share(progress.partial, progress.total)}%"></span>
          </span>
        </div>
        {#if progress.openStudentId}
          <a class="go" href={href(progress.openStudentId, activity.subject.id)}>{progress.done === progress.total ? MidReportText.OPEN_STUDENT : MidReportText.WRITE_IN_STUDENT}</a>
        {/if}
      </li>
    {/each}
  </ul>
{/each}

<style lang="scss">
  .hint,
  .sub {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .pillar {
    margin: var(--space-4) 0 var(--space-2);
    padding-bottom: var(--space-1);
    border-bottom: 2px solid var(--color-primary);
    color: var(--color-primary);
    font-size: var(--text-md);
    font-weight: 700;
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
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);

    h4 {
      margin: 0;
      font-size: var(--text-md);
      font-weight: 700;
    }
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
