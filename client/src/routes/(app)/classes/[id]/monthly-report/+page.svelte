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
  import { ClassReportText, SCALE_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import { monthRailRows, readMonth, sectionReady } from "#lib/utils/class-report.ts";

  const classId = $derived(page.params.id ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const report = $derived(new ClassReportState(classId, month));

  $effect(() => {
    const current = report;
    untrack(() => void current.load());
  });
</script>

{#snippet months()}
  <IepMonthPanel rows={monthRailRows(month, report.overview)} selected={month} onselect={(next) => goto(classMonthlyReportRoute(classId, next), { replaceState: true })} />
{/snippet}

{#if report.status === LoadStatus.OK && report.overview && report.report}
  <ReportShell side={months}>
    <IepDocSection plain id="report-overview" number={1} title={ClassReportText.OVERVIEW_TITLE}>
      <ReportOverview {classId} overview={report.overview} />
    </IepDocSection>
    <IepDocSection plain id="report-subjects" number={2} title={ClassReportText.SUBJECTS}>
      {#if report.report.subjects.length === 0}
        <p class="muted">{ClassReportText.NO_SUBJECTS}</p>
      {:else}
        <dl class="read">
          {#each report.report.subjects as section (section.subject.id)}
            <div>
              <dt>{section.subject.name}</dt>
              <dd>
                <span>{SCALE_LABEL[section.scale]}</span>
                <span class="muted">{ClassReportText.WRITTEN_BY} {section.writers.map((writer) => writer.name).join(", ") || ClassReportText.NO_REPORT}</span>
                <Badge label={ClassReportText.FOCUS_SAVED} tone={sectionReady(section) ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
              </dd>
            </div>
          {/each}
        </dl>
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

<style lang="scss">
  .muted {
    color: var(--color-text-muted);
  }

  dd {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
  }
</style>
