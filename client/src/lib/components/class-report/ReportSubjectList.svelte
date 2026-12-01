<script lang="ts">
  import { Avatar, Badge, CollapsibleGroup, ListPopover } from "#lib/components/ui/index.ts";
  import { ClassReportText, HOMEROOM_BADGE, SCALE_LABEL, SCALE_LEVEL_NAMES, YOURS_LABEL } from "#lib/constants/class-report.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { defaultOpenGroups, reportGroups, reportSectionId, reportSubjectProgress, sectionReady, visibleWriters, writtenSentence, writerInitials } from "#lib/utils/class-report.ts";
  import type { ReportOverview, ReportSection } from "#lib/validation/class-report.ts";

  // The subjects of the month by pillar: a card for each with its scale, who writes it, how far the class is, and the way to where it is written, in the report of a student.
  let { classId, sections, overview }: { classId: string; sections: readonly ReportSection[]; overview: ReportOverview } = $props();

  const href = (studentId: string, subjectId: string) => `${classMonthlyReportStudentRoute(classId, studentId, overview.month)}#${reportSectionId(subjectId)}`;
  const groups = $derived(reportGroups(sections, (item) => item.can_write, (item) => item.subject.pillar));
  // What is folded: set by the person; until they choose, the first view of the groups.
  let folded = $state<Record<string, boolean>>({});
  const openOf = (key: string) => folded[key] ?? defaultOpenGroups(groups)[key] ?? true;
  const share = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * 100));
</script>

<p class="hint">{ClassReportText.SUBJECTS_HINT}</p>
{#each groups as group (group.key)}
  <CollapsibleGroup id="subjects-{group.key}" title={group.label} count={group.items.length} open={openOf(group.key)} ontoggle={(next) => (folded[group.key] = next)}>
  <ul class="cards">
    {#each group.items as section (section.subject.id)}
      {@const names = visibleWriters(section.writers)}
      {@const progress = reportSubjectProgress(overview, section.subject.id)}
      <li class="card" class:mine={section.can_write}>
        <div class="top">
          <h4>{section.subject.name}</h4>
          <span class="badges">
            {#if section.can_write}<Badge label={YOURS_LABEL} tone={BadgeTone.INFO} />{/if}
            {#if section.homeroom_held}<Badge label={HOMEROOM_BADGE} tone={BadgeTone.NEUTRAL} />{/if}
            <Badge label={ClassReportText.FOCUS_SAVED} tone={sectionReady(section) ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
          </span>
        </div>
        <div class="scale">
          <span class="sub">{SCALE_LABEL[section.scale]}</span>
          <ul class="levels">
            {#each SCALE_LEVEL_NAMES[section.scale] as level (level)}<li class="level">{level}</li>{/each}
          </ul>
        </div>
        <div class="writers">
          <span class="sub">{ClassReportText.WRITTEN_BY}</span>
          <ul class="chips">
            {#each names.shown as writer (writer.person_id)}
              <li class="chip"><Avatar text={writerInitials(writer.name)} />{writer.name}</li>
            {:else}
              <li class="sub">{ClassReportText.NO_REPORT}</li>
            {/each}
            {#if names.rest.length > 0}
              <li><ListPopover id="writers-{section.subject.id}" label="+{names.rest.length}" dialogLabel="{ClassReportText.WRITTEN_BY}: {section.subject.name}" groups={[{ items: section.writers.map((writer) => ({ label: writer.name })) }]} /></li>
            {/if}
          </ul>
        </div>
        <div class="progress">
          <span class="sub">{writtenSentence(progress.done, progress.total)}</span>
          <span class="bar" aria-hidden="true">
            <span class="done" style:width="{share(progress.done, progress.total)}%"></span>
            <span class="partial" style:width="{share(progress.partial, progress.total)}%"></span>
          </span>
        </div>
        <!-- Only who writes the subject is led to where it is written. -->
        {#if section.can_write && progress.openStudentId}
          <a class="go" href={href(progress.openStudentId, section.subject.id)}>{progress.done === progress.total ? ClassReportText.OPEN_STUDENT : ClassReportText.WRITE_IN_STUDENT}</a>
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

  .scale,
  .writers,
  .progress {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .levels,
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .level {
    padding: 2px var(--space-3);
    border-radius: var(--radius-sm);
    background: var(--color-accent);
    font-size: var(--text-sm);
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
