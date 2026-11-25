<script lang="ts">
  import "@fontsource/source-serif-4/400.css";
  import "@fontsource/source-serif-4/400-italic.css";
  import "@fontsource/source-serif-4/700.css";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { GuardianPrintText } from "#lib/constants/copy.ts";
  import { reportPeriodLabel, reportTitle } from "#lib/utils/iep-report.ts";
  import { splitPoints } from "#lib/utils/points.ts";
  import { shortDateLabel, todayIn } from "#lib/utils/school-date.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";

  // What a guardian reads, as a sheet for A4 to keep: the same words as the page of the portal, with no score, strategy, comment or photo,
  // because the copy for the family holds none.
  let { report }: { report: GuardianReport } = $props();

  const notes = $derived(
    [
      { id: "strengths", title: GuardianPrintText.STRENGTHS, lines: splitPoints(report.report.strengths) },
      { id: "helps", title: GuardianPrintText.SUPPORT_NEEDS, lines: splitPoints(report.report.challenges) },
      { id: "home", title: GuardianPrintText.HOME_SCHOOL, lines: report.report.home_school_points },
    ].filter((note) => note.lines.length > 0),
  );
</script>

<article class="document">
  <h1>{reportTitle(report.report_type).toUpperCase()}</h1>

  <table class="facts">
    <tbody>
      <tr><th scope="row">{GuardianPrintText.STUDENT}</th><td>{report.student.full_name}</td></tr>
      <tr><th scope="row">{GuardianPrintText.PERIOD}</th><td>{reportPeriodLabel(report.period_start, report.period_end)}</td></tr>
      <tr><th scope="row">{GuardianPrintText.SHARED}</th><td>{shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(report.published_at)))}</td></tr>
    </tbody>
  </table>

  {#each report.report.goals as goal (goal.goal_id)}
    <table class="goal">
      <tbody>
        <tr><th scope="row">{GuardianPrintText.GOAL}</th><td>{#each splitPoints(goal.goal_text) as line, index (index)}<p>{line}</p>{/each}</td></tr>
        <tr><th scope="row">{GuardianPrintText.PROGRESS}</th><td>{goal.progress}</td></tr>
      </tbody>
    </table>
  {/each}

  {#if notes.length > 0}
    <table class="notes">
      <tbody>
        {#each notes as note (note.id)}
          <tr><th scope="row">{note.title}</th></tr>
          <tr><td>{#each note.lines as line, index (index)}<p>{line}</p>{/each}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}

  <p class="footer">{GuardianPrintText.FOOTER}</p>
</article>

<style lang="scss">
  // Dark on white like the sheets of the school: bordered tables, a shaded label column, the serif for the words.
  .document {
    font-family: var(--font-document);
    color: var(--color-text);
    background: var(--color-surface-card);
    font-size: 10.5pt;
    line-height: 1.5;
  }

  h1 {
    margin: 0 0 6mm;
    text-align: center;
    font-size: 14pt;
  }

  table {
    width: 100%;
    margin-bottom: 4mm;
    border-collapse: collapse;
    break-inside: avoid;
  }

  th,
  td {
    padding: 2mm 3mm;
    border: 1px solid var(--color-text);
    text-align: left;
    vertical-align: top;
  }

  th {
    width: 32mm;
    background: var(--color-surface-sunken);
    font-weight: 700;
  }

  .notes th {
    width: auto;
  }

  p {
    margin: 0;
  }

  p + p {
    margin-top: 1.5mm;
  }

  .footer {
    margin-top: 6mm;
    color: var(--color-text-muted);
    font-size: 9pt;
    font-style: italic;
  }
</style>
