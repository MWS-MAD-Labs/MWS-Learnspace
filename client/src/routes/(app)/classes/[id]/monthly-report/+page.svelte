<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import ReportOverview from "#lib/components/class-report/ReportOverview.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import { Badge, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, SCALE_LABEL, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { ClassReportProgressState } from "#lib/stores/class-report-progress.svelte.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import ClassReportReviewBar from "#lib/components/class-report/ClassReportReviewBar.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { groupByPillar, monthRailRows, readMonth, sectionReady } from "#lib/utils/class-report.ts";

  const classId = $derived(page.params.id ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  // The review of the month: its bar is at the top. Send to Coordinator is not here: it is in the row of tabs on the page of a student, where the report is opened.
  const review = new ClassReportReviewState();
  const report = $derived(new ClassReportState(classId, month));
  const months = $derived(new ClassReportProgressState(classId));

  $effect(() => {
    const current = report;
    // What the report says changes when it is sent or sent back.
    void review.changes;
    untrack(() => void current.load());
  });
  $effect(() => {
    void review.point(classId, month);
  });
  // Where each month stands, reloaded when this report is sent or sent back.
  $effect(() => {
    const current = months;
    void review.changes;
    untrack(() => void current.load());
  });
</script>

{#snippet side()}
  <IepMonthPanel rows={monthRailRows(month, report.overview, months.statuses)} selected={month} onselect={(next) => goto(classMonthlyReportRoute(classId, next), { replaceState: true })} />
{/snippet}

{#if report.status === LoadStatus.OK && report.overview && report.report}
  <ReportShell {side}>
    <ClassReportReviewBar {review} />
    <IepDocSection plain id="report-overview" number={1} title={ClassReportText.OVERVIEW_TITLE}>
      <ReportOverview {classId} overview={report.overview} />
    </IepDocSection>
    <IepDocSection plain id="report-subjects" number={2} title={ClassReportText.SUBJECTS}>
      {#if report.report.subjects.length === 0}
        <p class="muted">{ClassReportText.NO_SUBJECTS}</p>
      {:else}
        {#each groupByPillar(report.report.subjects) as group (group.pillar ?? "none")}
          <h3 class="pillar">{group.label}</h3>
          <dl class="read">
          {#each group.items as section (section.subject.id)}
            <div>
              <dt>{section.subject.name}</dt>
              <dd>
                <Badge label={ClassReportText.FOCUS_SAVED} tone={sectionReady(section) ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
                <span class="sub">{SCALE_LABEL[section.scale]}</span>
                <ul class="lines">
                  {#each SCALE_LEVEL_NAMES[section.scale] as level (level)}<li>{level}</li>{/each}
                </ul>
                <span class="sub">{ClassReportText.WRITTEN_BY}</span>
                <ul class="lines">
                  {#each section.writers as writer (writer.person_id)}<li>{writer.name}</li>{:else}<li class="muted">{ClassReportText.NO_REPORT}</li>{/each}
                </ul>
              </dd>
            </div>
          {/each}
          </dl>
        {/each}
      {/if}
    </IepDocSection>
  </ReportShell>
{:else if report.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if report.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if report.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ClassReportText.FAILED} onretry={() => report.load()} />
{:else}
  <InlineLoader label={ClassReportText.LOADING} />
{/if}

<ReportRevisionDialog {review} />

<style lang="scss">
  .muted {
    color: var(--color-text-muted);
  }

  // A pillar is told once above its subjects, and the subjects of a pillar sit side by side, so a class with many does not make a long page.
  .pillar {
    margin: var(--space-3) 0 var(--space-2);
    padding-bottom: var(--space-1);
    border-bottom: 2px solid var(--color-primary);
    color: var(--color-primary);
    font-size: var(--text-md);
    font-weight: 700;
  }

  .read {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: var(--space-4);
    margin: 0;
  }

  dd {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    align-items: flex-start;
  }


  .sub {
    margin-block-start: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .lines {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
