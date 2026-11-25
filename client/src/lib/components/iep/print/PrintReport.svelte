<script lang="ts">
  import "@fontsource/source-serif-4/400.css";
  import "@fontsource/source-serif-4/400-italic.css";
  import "@fontsource/source-serif-4/700.css";
    import { IepPrintText, IepReportText } from "#lib/constants/copy.ts";
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import { SCORES, SCORING_GUIDE, scoreChoiceLabel, weekName, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { REPORT_TYPE_LABEL, reportGoalGroups, reportGoalSections, reportPeriodLabel, reportPhotos, reportWeekNotes, type ReportSheet } from "#lib/utils/iep-report.ts";

  // A report as the school keeps it on paper: a table for the facts, a table for each goal with its score marked, the scoring guide, then
  // the notes of the weeks under their letters.
  // `photoPath` is where a photo of the report is read: the staff and the family have their own.
  // `forFamily` is the sheet the guardians keep: its footer says it was written for them.
  let { report, photoPath, forFamily = false }: { report: ReportSheet; photoPath: (attachmentId: string) => string; forFamily?: boolean } = $props();

  const snapshot = $derived(report.snapshot);
  const groups = $derived(reportGoalGroups(reportGoalSections(snapshot)));
  // The oldest week first, as the weeks were lived.
  const notes = $derived([...reportWeekNotes(snapshot)].reverse());
  const manyWeeks = $derived(notes.length > 1);
  const photos = $derived(reportPhotos(snapshot));
  const when = $derived(report.report_type === "WEEKLY" ? weekName(report.period_start) : reportPeriodLabel(report.period_start, report.period_end));
  const points = (text: string) =>
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "");
</script>

{#snippet weeks(pick: (note: (typeof notes)[number]) => string[])}
  {#each notes as week (week.week_starting)}
    {@const paragraphs = pick(week)}
    {#if paragraphs.length > 0}
      <div class="week">
        {#if manyWeeks}<p class="when">{weekShortLabel(week.week_starting)}</p>{/if}
        {#each paragraphs as paragraph, index (index)}<p>{paragraph}</p>{/each}
      </div>
    {/if}
  {/each}
{/snippet}

<article class="document">
  <header class="letterhead">
    <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} />
    <address>
      {#each SCHOOL_LETTERHEAD.ADDRESS_LINES as line (line)}<span>{line}</span>{/each}
      <span>{SCHOOL_LETTERHEAD.PHONE}</span>
      <span>{SCHOOL_LETTERHEAD.WEBSITE}</span>
      <span>{SCHOOL_LETTERHEAD.EMAIL}</span>
    </address>
  </header>

  <h1>{REPORT_TYPE_LABEL[report.report_type].toUpperCase()} {IepPrintText.TITLE_WORDS}</h1>

  <table class="facts">
    <tbody>
      <tr><th scope="row">{IepPrintText.STUDENT_NAME}</th><td>{report.student.full_name}</td></tr>
      <tr><th scope="row">{IepPrintText.CLASS}</th><td>{report.class_label ?? ""}</td></tr>
      <tr><th scope="row">{IepPrintText.WEEK_DATE}</th><td>{when}</td></tr>
      <tr><th scope="row">{IepPrintText.SE_TEACHER}</th><td>{report.se_teachers.join(", ")}</td></tr>
    </tbody>
  </table>

  <h2>A. {IepPrintText.PROGRESS}</h2>

  {#each groups as group (group.long?.id ?? "other")}
    {#each group.sections as section, position (section.goal.goal_id)}
      <!-- The heading of a long term goal stays with its first goal on one page. -->
      <div class="unit">
        {#if position === 0 && (groups.length > 1 || group.long)}
          <div class="long">
            <p class="long-title">{group.long ? `${IepReportText.LONG_GOAL} ${group.long.number}: ${group.long.area}` : IepReportText.OTHER_GOALS}</p>
            {#if group.long}<p class="long-words">{group.long.statement}</p>{/if}
          </div>
        {/if}
        <table class="goal">
          <thead>
            <tr>
              <th scope="col" class="goal-col">{IepPrintText.GOALS_ADDRESSED}</th>
              {#each SCORES as score (score)}<th scope="col" class="score-col">{scoreChoiceLabel(score).replace(" (", "\n(")}</th>{/each}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="goal-col">
                {#each points(section.goal.goal_text) as point, index (index)}<p>{point}</p>{/each}
                {#if section.goal.short_goal}<p class="from">{IepReportText.FROM_SHORT} {section.goal.short_goal.number}</p>{/if}
              </td>
              {#each SCORES as score (score)}<td class="score-col">{section.latest.score === Number(score) ? IepPrintText.MARK : ""}</td>{/each}
            </tr>
            <tr><th scope="row" colspan="6" class="label">{IepPrintText.STRATEGY_USED}</th></tr>
            <tr><td colspan="6">{section.latest.strategy_support}</td></tr>
            <tr><th scope="row" colspan="6" class="label">{IepPrintText.RESPONSE_OUTCOME}</th></tr>
            <tr><td colspan="6">{section.latest.response_outcome}</td></tr>
          </tbody>
        </table>
      </div>
      {#if section.earlier.length > 0}
        <table class="earlier">
          <caption>{IepPrintText.EARLIER}</caption>
          <thead><tr><th scope="col">{IepPrintText.PERIOD}</th><th scope="col" class="narrow">{IepPrintText.SCORE}</th><th scope="col">{IepPrintText.RESPONSE_OUTCOME}</th></tr></thead>
          <tbody>
            {#each section.earlier as entry (entry.entry_id)}
              <tr><th scope="row">{weekShortLabel(entry.week_starting)}</th><td class="narrow">{entry.score}</td><td>{entry.response_outcome}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    {/each}
  {/each}

  <table class="guide">
    <caption>{IepPrintText.SCORING_GUIDE}</caption>
    <tbody>
      {#each SCORING_GUIDE as row (row.score)}
        <tr><th scope="row">{row.score} = {row.name}</th><td>{row.meaning}</td></tr>
      {/each}
    </tbody>
  </table>

  <table class="notes">
    <tbody>
      <tr><th scope="row">B. {IepPrintText.STRENGTHS}</th></tr>
      <tr><td>{@render weeks((week) => points(week.strengths))}</td></tr>
      <tr><th scope="row">C. {IepPrintText.CHALLENGES}</th></tr>
      <tr><td>{@render weeks((week) => points(week.challenges))}</td></tr>
      <tr><th scope="row">{IepPrintText.SPECIAL_NOTE}</th></tr>
      <tr><td>{@render weeks((week) => (week.special_note ? points(week.special_note) : []))}</td></tr>
      <tr><th scope="row">D. {IepPrintText.HOME_SCHOOL}</th></tr>
      <tr><td>{@render weeks((week) => week.home_school_points)}</td></tr>
    </tbody>
  </table>

  {#if photos.length > 0}
    <section class="documentation">
      <h2>E. {IepPrintText.DOCUMENTATION}</h2>
      <ul class="photos">
        {#each photos as photo (photo.attachment_id)}
          <li>
            <img src={photoPath(photo.attachment_id)} alt="{photo.name}" />
            <span>{weekShortLabel(photo.week_starting)}</span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <table class="signatures">
    <tbody>
      <tr>
        <th scope="col">{IepPrintText.TEACHER_SIGN}</th>
        <th scope="col">{IepPrintText.COORDINATOR_SIGN}</th>
      </tr>
      <tr><td class="sign-room"></td><td class="sign-room"></td></tr>
    </tbody>
  </table>
  <footer class="footer">
    <span>{SCHOOL_LETTERHEAD.NAME} | {SCHOOL_LETTERHEAD.WEBSITE}</span>
    <span>{forFamily ? `${IepPrintText.FOOTER_FAMILY} ${report.student.full_name}.` : IepPrintText.FOOTER_STAFF}</span>
  </footer>
</article>

<style lang="scss">
  // Dark on white, set for A4 like the sheets the school already uses: bordered tables, a shaded heading row, the serif for the words.
  .document {
    print-color-adjust: exact;
    font-family: var(--font-document);
    color: var(--color-text);
    background: var(--color-surface-card);
    font-size: 10pt;
    line-height: 1.45;
  }

  // The letterhead: the mark of the school on the left, where it is and how to reach it on the right, under a line of the colour of the school.
  .letterhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6mm;
    margin-bottom: 5mm;
    padding-bottom: 3mm;
    border-bottom: 0.8mm solid var(--color-primary);

    img {
      display: block;
      width: 20mm;
      height: auto;
    }

    address {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-family: var(--font-body);
      font-size: 8.5pt;
      font-style: normal;
      line-height: 1.35;
      text-align: right;
    }
  }

  .footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2mm 6mm;
    margin-top: 6mm;
    padding-top: 2mm;
    border-top: 0.3mm solid var(--color-text-muted);
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: 8pt;
  }

  h1,
  h2,
  th,
  caption,
  .long-title,
  .when {
    font-family: var(--font-body);
  }

  h1 {
    margin: 0 0 4mm;
    text-align: center;
    font-size: 14pt;
    font-weight: 700;
  }

  h2 {
    margin: 5mm 0 2mm;
    font-size: 11pt;
    font-weight: 700;
    break-after: avoid;
  }

  table {
    width: 100%;
    margin-bottom: 4mm;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 1.5mm 2.5mm;
    border: 0.3mm solid var(--color-text);
    text-align: left;
    vertical-align: top;
  }

  th {
    font-weight: 700;
  }

  td p,
  .week p {
    margin: 0 0 1.5mm;
  }

  td p:last-child,
  .week p:last-child {
    margin-bottom: 0;
  }

  .facts th {
    width: 40mm;
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .unit {
    break-inside: avoid;
  }

  .long {
    margin: 4mm 0 2mm;
  }

  .long-title {
    margin: 0;
    font-weight: 700;
  }

  .long-words {
    margin: 0;
    color: var(--color-text-muted);
  }

  .goal {
    break-inside: avoid;
  }

  .goal thead th {
    background: var(--color-primary);
    color: var(--color-text-inverse);
    font-size: 8.5pt;
    line-height: 1.25;
    white-space: pre-line;
    text-align: center;
  }

  .goal thead .goal-col {
    text-align: left;
    font-size: 10pt;
  }

  .score-col {
    width: 19mm;
    text-align: center;
  }

  td.score-col {
    font-size: 12pt;
    vertical-align: middle;
  }

  .from {
    color: var(--color-text-muted);
    font-size: 8.5pt;
  }

  .label {
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .earlier {
    font-size: 9pt;
  }

  .earlier caption,
  .guide caption {
    padding-bottom: 1mm;
    text-align: left;
    font-weight: 700;
  }

  .earlier thead th {
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .earlier th[scope="row"] {
    width: 34mm;
    font-weight: 400;
  }

  .narrow {
    width: 14mm;
    text-align: center;
  }

  // Every photo is 4:3, two to a row, and none is split across a page.
  .photos {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 4mm;
    margin: 2mm 0 0;
    padding: 0;
    list-style: none;
  }

  .photos li {
    break-inside: avoid;
  }

  .photos img {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
  }

  .photos span {
    font-size: 8pt;
  }

  .documentation {
    margin-top: 4mm;
  }

  .guide {
    margin-top: 2mm;
    font-size: 9pt;
    break-inside: avoid;
  }

  .guide th {
    width: 42mm;
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .notes th {
    background: var(--color-primary);
    color: var(--color-text-inverse);
    break-after: avoid;
  }

  .notes td {
    padding: 2mm 2.5mm 3mm;
  }

  .week + .week {
    margin-top: 2.5mm;
  }

  .when {
    font-size: 9pt;
    font-weight: 700;
    color: var(--color-text-muted);
  }

  .notes tr {
    break-inside: avoid;
  }

  .signatures {
    margin-top: 6mm;
    break-inside: avoid;

    th {
      width: 50%;
      background: var(--color-primary);
    color: var(--color-text-inverse);
      text-align: center;
    }
  }

  .sign-room {
    height: 22mm;
  }
</style>
