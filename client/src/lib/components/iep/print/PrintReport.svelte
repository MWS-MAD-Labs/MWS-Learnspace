<script lang="ts">
  import "@fontsource/source-serif-4/400.css";
  import "@fontsource/source-serif-4/400-italic.css";
  import "@fontsource/source-serif-4/700.css";
  import { IepPrintText, IepReportText } from "#lib/constants/copy.ts";
  import { EvidenceSection, scoreName, sectionTitle, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { REPORT_STATUS_LABEL, preparedLine, reportGoalGroups, reportGoalSections, reportPeriodLabel, reportTitle, reportWeekNotes } from "#lib/utils/iep-report.ts";
  import type { IepReport } from "#lib/validation/iep-report.ts";

  // A report of weeks as the school keeps it on paper: the goals under their long term goal with how each went, then the notes of the weeks.
  let { report }: { report: IepReport } = $props();

  const snapshot = $derived(report.current.snapshot);
  const groups = $derived(reportGoalGroups(reportGoalSections(snapshot)));
  const notes = $derived(reportWeekNotes(snapshot));
  // The titles of the notes without the letter they have among the sections of a week (A, B, C, D): the paper has only these.
  const plain = (title: string) => title.replace(/^[A-Z]\.\s*/, "");
  const lines = (text: string) =>
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "");
</script>

<article class="document">
  <header class="cover">
    <p class="kind">{IepPrintText.TITLE}</p>
    <h1>{reportTitle(report.report_type)}</h1>
    <dl class="facts">
      <div><dt>{IepPrintText.STUDENT}</dt><dd>{report.student.full_name}</dd></div>
      {#if report.student.nis}<div><dt>{IepPrintText.NIS}</dt><dd>{report.student.nis}</dd></div>{/if}
      <div><dt>{IepPrintText.PERIOD}</dt><dd>{reportPeriodLabel(report.period_start, report.period_end)}</dd></div>
      <div><dt>{IepPrintText.STATUS}</dt><dd class="status">{REPORT_STATUS_LABEL[report.status]}</dd></div>
      <div><dt>{IepPrintText.PREPARED}</dt><dd>{preparedLine(report.current.generated_by, report.current.generated_at, report.current.version_number).replace(`${IepReportText.PREPARED_BY} `, "")}</dd></div>
    </dl>
  </header>

  {#each groups as group (group.long?.id ?? "other")}
    <section class="long">
      {#if groups.length > 1 || group.long}
        <h2>
          {group.long ? `${IepReportText.LONG_GOAL} ${group.long.number}` : IepReportText.OTHER_GOALS}{#if group.long}<span class="area">{group.long.area}</span>{/if}
        </h2>
        {#if group.long}<p class="statement">{group.long.statement}</p>{/if}
      {/if}
      {#each group.sections as section (section.goal.goal_id)}
        <div class="goal">
          <h3>
            <span>{IepPrintText.GOAL} {section.number}{#if section.goal.short_goal}{" "}<span class="from">{IepReportText.FROM_SHORT} {section.goal.short_goal.number}</span>{/if}</span>
            {#if section.goal.status === "ACHIEVED"}<span class="achieved">{IepPrintText.ACHIEVED}</span>{/if}
          </h3>
          <ul class="words">
            {#each lines(section.goal.goal_text) as line, index (index)}<li>{line}</li>{/each}
          </ul>
          <dl>
            <div><dt>{IepPrintText.SCORE}</dt><dd>{section.latest.score} ({scoreName(section.latest.score)})</dd></div>
            <div><dt>{IepPrintText.STRATEGY}</dt><dd>{section.latest.strategy_support}</dd></div>
            <div><dt>{IepPrintText.OUTCOME}</dt><dd>{section.latest.response_outcome}</dd></div>
          </dl>
          {#if section.earlier.length > 0}
            <table>
              <caption>{IepPrintText.EARLIER}</caption>
              <thead><tr><th scope="col">{IepPrintText.PERIOD}</th><th scope="col">{IepPrintText.SCORE}</th><th scope="col">{IepPrintText.OUTCOME}</th></tr></thead>
              <tbody>
                {#each section.earlier as entry (entry.entry_id)}
                  <tr><th scope="row">{weekShortLabel(entry.week_starting)}</th><td class="score">{entry.score}</td><td>{entry.response_outcome}</td></tr>
                {/each}
              </tbody>
            </table>
          {/if}
        </div>
      {/each}
    </section>
  {/each}

  {#if notes.length > 0}
    <section class="notes">
      <h2>{IepReportText.WEEK_NOTES_TITLE}</h2>
      {#each notes as week (week.week_starting)}
        <div class="week">
          <h3>{weekShortLabel(week.week_starting)}</h3>
          <dl>
            {#if week.strengths}<div><dt>{plain(sectionTitle(EvidenceSection.STRENGTHS))}</dt><dd>{week.strengths}</dd></div>{/if}
            {#if week.challenges}<div><dt>{plain(sectionTitle(EvidenceSection.CHALLENGES))}</dt><dd>{week.challenges}</dd></div>{/if}
            {#if week.special_note}<div><dt>{IepReportText.SPECIAL_NOTE}</dt><dd>{week.special_note}</dd></div>{/if}
            {#if week.home_school_points.length > 0}
              <div>
                <dt>{plain(sectionTitle(EvidenceSection.HOME_SCHOOL))}</dt>
                <dd><ul>{#each week.home_school_points as point, index (index)}<li>{point}</li>{/each}</ul></dd>
              </div>
            {/if}
          </dl>
        </div>
      {/each}
    </section>
  {/if}

  <section class="signatures">
    <div class="sign"><span class="line"></span><span>{IepPrintText.TEACHER_SIGN}</span><span class="small">{IepPrintText.SIGNATURE}, {IepPrintText.DATE}</span></div>
    <div class="sign"><span class="line"></span><span>{IepPrintText.COORDINATOR_SIGN}</span><span class="small">{IepPrintText.SIGNATURE}, {IepPrintText.DATE}</span></div>
  </section>
</article>

<style lang="scss">
  // Dark on white, set for A4, in the serif of the IEP of the semester; the headings and labels stay in the sans of the app.
  .document {
    font-family: var(--font-document);
    color: var(--color-text);
    background: var(--color-surface-card);
    font-size: 10.5pt;
    line-height: 1.45;
  }

  h1,
  h2,
  h3,
  dt,
  caption,
  thead th,
  .kind,
  .small,
  .signatures {
    font-family: var(--font-body);
  }

  h1,
  h2,
  h3 {
    font-weight: 700;
  }

  .cover {
    padding-bottom: 3mm;
    margin-bottom: 5mm;
    border-bottom: 0.5mm solid var(--color-text);
  }

  .kind {
    margin: 0;
    color: var(--color-text-muted);
    font-size: 9pt;
  }

  h1 {
    margin: 1mm 0 3mm;
    font-size: 18pt;
  }

  dl {
    display: grid;
    gap: 1.5mm;
    margin: 0 0 2mm;
  }

  dl > div {
    display: grid;
    grid-template-columns: 42mm 1fr;
    gap: 3mm;
    align-items: baseline;
    break-inside: avoid;
  }

  dt {
    color: var(--color-text-muted);
  }

  dd {
    margin: 0;
    white-space: pre-line;
  }

  .status {
    font-weight: 700;
  }

  section {
    margin-bottom: 6mm;
  }

  h2 {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 3mm;
    margin: 0 0 1.5mm;
    padding-bottom: 1mm;
    border-bottom: 0.3mm solid var(--color-border-strong);
    font-size: 12pt;
    break-after: avoid;
  }

  .area {
    color: var(--color-text-muted);
    font-size: 10pt;
    font-weight: 400;
  }

  .statement {
    margin: 0 0 3mm;
    color: var(--color-text-muted);
  }

  .goal {
    margin: 4mm 0 0 3mm;
    padding-left: 4mm;
    border-left: 0.5mm solid var(--color-border-strong);
    break-inside: avoid;
  }

  h3 {
    display: flex;
    flex-wrap: wrap;
    gap: 3mm;
    margin: 0 0 1mm;
    font-size: 10.5pt;
    break-after: avoid;
  }

  .from,
  .achieved {
    color: var(--color-text-muted);
    font-size: 9pt;
    font-weight: 400;
  }

  .words,
  ul {
    margin: 0 0 2mm;
    padding-left: 5mm;
  }

  table {
    width: 100%;
    margin-top: 2mm;
    border-collapse: collapse;
    font-size: 9.5pt;
  }

  caption {
    padding-bottom: 1mm;
    text-align: left;
    font-weight: 700;
  }

  th,
  td {
    padding: 1.2mm 2mm;
    border: 0.3mm solid var(--color-text-muted);
    text-align: left;
    vertical-align: top;
    font-weight: 400;
  }

  thead th {
    background: var(--color-surface-sunken);
    font-weight: 700;
  }

  .score {
    width: 14mm;
    text-align: center;
  }

  tr {
    break-inside: avoid;
  }

  .week {
    margin-top: 3mm;
    break-inside: avoid;
  }

  .signatures {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12mm;
    margin-top: 14mm;
    break-inside: avoid;
  }

  .sign {
    display: flex;
    flex-direction: column;
    gap: 1mm;
  }

  .line {
    height: 14mm;
    border-bottom: 0.3mm solid var(--color-text);
  }

  .small {
    color: var(--color-text-muted);
    font-size: 8.5pt;
  }
</style>
