<script lang="ts">
  import "@fontsource/source-serif-4/400.css";
  import "@fontsource/source-serif-4/400-italic.css";
  import "@fontsource/source-serif-4/700.css";
    import { IepPrintText, IepReportText } from "#lib/constants/copy.ts";
  import { goalTagLabel } from "#lib/utils/iep.ts";
  import { midSheetRows } from "#lib/utils/iep-mid.ts";
  import { monthYearLabel } from "#lib/utils/school-date.ts";
  import SchoolFooter from "./SchoolFooter.svelte";
  import ReportBanner from "#lib/components/class-report/ReportBanner.svelte";
  import ReportPanel from "#lib/components/class-report/ReportPanel.svelte";
  import { SCORES, SCORING_GUIDE, scoreChoiceLabel, weekName, weekNumberLabel, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { REPORT_TYPE_LABEL, groupWeeksByMonth, reportGoalGroups, reportGoalSections, reportPeriodLabel, reportPhotos, reportWeekNotes, reportWords, type ReportSheet } from "#lib/utils/iep-report.ts";
  import { appPath } from "#lib/utils/app-path.ts";

  // A report as the school keeps it on paper: a table for the facts, a table for each goal with its score marked, the scoring guide, then
  // the notes of the weeks under their letters.
  // `screen` sets it in the page, the whole width of it, on the rainbow of the school in a panel, as the other reports are.
  // `photoPath` is where a photo of the report is read: the staff and the family have their own.
  // `forFamily` is the sheet the guardians keep: its footer says it was written for them.
  let { report, photoPath, forFamily = false, screen = false }: { report: ReportSheet; photoPath: (attachmentId: string) => string; forFamily?: boolean; screen?: boolean } = $props();

  const snapshot = $derived(report.snapshot);
  const groups = $derived(reportGoalGroups(reportGoalSections(snapshot)));
  // The oldest week first, as the weeks were lived.
  const notes = $derived([...reportWeekNotes(snapshot)].reverse());
  const manyWeeks = $derived(notes.length > 1);
  const words = $derived(reportWords(report.report_type));
  const weekly = $derived(report.report_type === "WEEKLY");
  // The notes of a week stand under its name; those of a month or a semester under the months, the first month first.
  const noteGroups = $derived(weekly ? [{ month: "", title: "", items: notes }] : groupWeeksByMonth(notes));
  // The weeks before the latest one of a goal, and for a month or a semester every week of it under its month.
  const progressOf = (section: ReturnType<typeof reportGoalSections>[number]) => (weekly ? [{ month: "", title: "", items: section.earlier }] : groupWeeksByMonth([section.latest, ...section.earlier]));
  const photos = $derived(reportPhotos(snapshot));
  const mid = $derived(report.report_type === "MID_SEMESTER");
  const midRows = $derived(midSheetRows(snapshot));
  const midMonths = $derived([...new Set(midRows.flatMap((row) => Object.keys(row.byMonth)))].sort());
  const noteOf = (goalId: string) => snapshot.goal_notes?.find((item) => item.goal_id === goalId)?.text.trim() ?? "";
  const when = $derived(report.report_type === "WEEKLY" ? weekName(report.period_start) : reportPeriodLabel(report.period_start, report.period_end));
  // Four months or more are written short ("Jul 2026"), so each fits its column in one line.
  const monthHead = (month: string) => {
    const label = monthYearLabel(`${month}-01`);
    if (midMonths.length < 4) return label;
    const [name, year] = label.split(" ");
    return `${(name ?? "").slice(0, 3)} ${year ?? ""}`.trim();
  };
  const points = (text: string) =>
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "");
</script>

{#snippet noteTable(title: string, pick: (note: (typeof notes)[number]) => string[])}
  {@const groups = noteGroups.map((group) => ({ ...group, items: group.items.filter((week) => pick(week).length > 0) })).filter((group) => group.items.length > 0)}
  {#if groups.length > 0}
    <!-- Each week in a row of its own under its month, the name of the week in a narrow column, so the notes of many weeks line up. -->
    <table class="week-notes">
      <thead><tr><th scope="col" colspan={manyWeeks ? 2 : 1} class="label">{title}</th></tr></thead>
      <tbody>
        {#each groups as group (group.month)}
          {#if group.title}<tr><th scope="rowgroup" colspan="2" class="month-row">{group.title}</th></tr>{/if}
          {#each group.items as week (week.week_starting)}
            <tr>
              {#if manyWeeks}<th scope="row" class="when-col">{group.title ? weekNumberLabel(week.week_starting) : weekShortLabel(week.week_starting)}</th>{/if}
              <td>{#each pick(week) as paragraph, index (index)}<p>{paragraph}</p>{/each}</td>
            </tr>
          {/each}
        {/each}
      </tbody>
    </table>
  {/if}
{/snippet}

{#snippet band(title: string)}
  <!-- The title of a part is the heading row of a table, as the parts under it are. -->
  <table class="band"><thead><tr><th scope="col"><h2>{title}</h2></th></tr></thead></table>
{/snippet}

{#snippet banner()}
  <ReportBanner title="{REPORT_TYPE_LABEL[report.report_type]} {IepPrintText.TITLE_WORDS}" />
{/snippet}

{#snippet sheet()}
  <table class="facts">
    <tbody>
      <tr><th scope="row">{IepPrintText.STUDENT_NAME}</th><td>{report.student.full_name}</td></tr>
      <tr><th scope="row">{IepPrintText.CLASS}</th><td>{report.class_label ?? ""}</td></tr>
      <tr><th scope="row">{words.when}</th><td>{when}</td></tr>
      <tr><th scope="row">{IepPrintText.SE_TEACHER}</th><td>{report.se_teachers.join(", ")}</td></tr>
    </tbody>
  </table>

  {#if mid}
    <!-- The middle of the semester as the school writes it: the goals, the scores marked, each goal said, and the parents asked; the weeks and the photos are in the monthly reports. -->
    {@render band(`A. ${IepPrintText.GOALS}`)}
    <table class="goal-list">
      <tbody>
        {#each midRows as row (row.id)}
          <tr><th scope="row" class="goal-no">{goalTagLabel(row.number)}</th><td>{#each points(row.text) as point, index (index)}<p>{point}</p>{/each}</td></tr>
        {/each}
      </tbody>
    </table>

    {@render band(`B. ${words.progress}`)}
    <table class="goal marks">
      <thead>
        <tr>
          <th scope="col" class="goal-col" colspan="2">{IepPrintText.GOAL}</th>
          {#each SCORES as score (score)}<th scope="col" class="score-col">{scoreChoiceLabel(score).replace(" (", "\n(")}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each midRows as row (row.id)}
          <tr>
            <th scope="row" class="tag-col">{goalTagLabel(row.number)}</th>
            <td class="goal-col">{row.title}</td>
            {#each SCORES as score (score)}<td class="score-col">{row.score === Number(score) ? IepPrintText.MARK : ""}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
    {#if midMonths.length > 0}
      <table class="months">
        <caption>{IepPrintText.SCORES_BY_MONTH}</caption>
        <thead>
          <tr>
            <th scope="col" class="goal-col">{IepPrintText.GOAL}</th>
            {#each midMonths as month (month)}<th scope="col" class="score-col month-col">{monthHead(month)}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each midRows as row (row.id)}
            <tr>
              <td class="goal-col">{goalTagLabel(row.number)}</td>
              {#each midMonths as month (month)}<td class="score-col">{row.byMonth[month] ?? "-"}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}

    {@render band(`C. ${IepPrintText.GOAL_ACHIEVEMENT}`)}
    {#each midRows as row (row.id)}
      <table class="notes said">
        <tbody>
          <tr><th scope="row" class="tag-col">{goalTagLabel(row.number)}</th><th scope="col">{row.title}</th></tr>
          <tr><td colspan="2">{#each points(noteOf(row.id)) as paragraph, index (index)}<p>{paragraph}</p>{:else}<p>-</p>{/each}</td></tr>
        </tbody>
      </table>
    {/each}

    {#if snapshot.recommendations && snapshot.recommendations.length > 0}
      {@render band(`D. ${IepPrintText.RECOMMENDATIONS}`)}
      <table class="notes">
        <tbody>
          <tr><td><ul class="points">{#each snapshot.recommendations as point, index (index)}<li>{point}</li>{/each}</ul></td></tr>
        </tbody>
      </table>
    {/if}

    <table class="guide">
      <caption>{IepPrintText.SCORING_GUIDE}</caption>
      <tbody>
        {#each SCORING_GUIDE as row (row.score)}
          <tr><th scope="row">{row.score} = {row.name}</th><td>{row.meaning}</td></tr>
        {/each}
      </tbody>
    </table>
  {:else}
  {@render band(`A. ${words.progress}`)}

  {#each groups as group (group.long?.id ?? "other")}
    {#each group.sections as section, position (section.goal.goal_id)}
      <!-- The heading of a long term goal stays with its first goal on one page. -->
      <div class="unit">
        {#if position === 0 && (groups.length > 1 || group.long)}
          <table class="notes long">
            <tbody>
              {#if group.long}
                <tr><th scope="row" class:tag-col={group.long.area} colspan={group.long.area ? 1 : 2}>{IepReportText.LONG_GOAL} {group.long.number}</th>{#if group.long.area}<th scope="col">{group.long.area}</th>{/if}</tr>
                <tr><td colspan="2">{group.long.statement}</td></tr>
              {:else}
                <tr><th scope="row" colspan="2">{IepReportText.OTHER_GOALS}</th></tr>
              {/if}
            </tbody>
          </table>
        {/if}
        <table class="goal">
          <thead>
            <tr>
              <th scope="col" class="goal-col">{words.addressed}</th>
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
          <caption>{words.earlier}</caption>
          <thead>
            <tr>
              <th scope="col">{IepPrintText.PERIOD}</th>
              {#each SCORES as score (score)}<th scope="col" class="mark-col">{score}</th>{/each}
              <th scope="col">{IepPrintText.RESPONSE_OUTCOME}</th>
            </tr>
          </thead>
          <tbody>
            {#each progressOf(section) as group (group.month)}
              {#if group.title}<tr><th scope="rowgroup" colspan="7" class="month-row">{group.title}</th></tr>{/if}
              {#each group.items as entry (entry.entry_id)}
                <tr>
                  <th scope="row">{group.title ? weekNumberLabel(entry.week_starting) : weekShortLabel(entry.week_starting)}</th>
                  {#each SCORES as score (score)}<td class="mark-col">{entry.score === Number(score) ? IepPrintText.MARK : ""}</td>{/each}
                  <td>{entry.response_outcome}</td>
                </tr>
              {/each}
            {/each}
          </tbody>
        </table>
      {/if}
      <!-- The middle of the semester says of each goal how it began, what was done and where it stands. -->
      {#if report.report_type === "MID_SEMESTER" && noteOf(section.goal.goal_id)}
        <table class="notes">
          <tbody>
            <tr><th scope="row">{IepPrintText.GOAL_ACHIEVEMENT}</th></tr>
            <tr><td>{#each points(noteOf(section.goal.goal_id)) as paragraph, index (index)}<p>{paragraph}</p>{/each}</td></tr>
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

  <!-- After the scores they stand on: what the teacher made of the period, and what the parents are asked to do. -->
  {#if snapshot.narrative?.trim()}
    <table class="notes">
      <tbody>
        <tr><th scope="row">{words.observation}</th></tr>
        <tr><td>{#each points(snapshot.narrative) as paragraph, index (index)}<p>{paragraph}</p>{/each}</td></tr>
      </tbody>
    </table>
  {/if}
  {#if snapshot.recommendations && snapshot.recommendations.length > 0}
    <table class="notes">
      <tbody>
        <tr><th scope="row">{IepPrintText.RECOMMENDATIONS}</th></tr>
        <tr><td><ul class="points">{#each snapshot.recommendations as point, index (index)}<li>{point}</li>{/each}</ul></td></tr>
      </tbody>
    </table>
  {/if}

  {@render noteTable(`B. ${words.strengths}`, (week) => points(week.strengths))}
  {@render noteTable(`C. ${IepPrintText.CHALLENGES}`, (week) => points(week.challenges))}
  {@render noteTable(IepPrintText.SPECIAL_NOTE, (week) => (week.special_note ? points(week.special_note) : []))}
  {@render noteTable(`D. ${IepPrintText.HOME_SCHOOL}`, (week) => week.home_school_points)}

  {#if photos.length > 0}
    <section class="documentation">
      {@render band(`E. ${IepPrintText.DOCUMENTATION}`)}
      <ul class="photos">
        {#each photos as photo (photo.attachment_id)}
          <li>
            <img src={appPath(photoPath(photo.attachment_id))} alt="{photo.name}" />
            <span>{weekShortLabel(photo.week_starting)}</span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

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
{/snippet}

{#if screen}
  <ReportPanel note={forFamily ? `${IepPrintText.FOOTER_FAMILY} ${report.student.full_name}.` : IepPrintText.FOOTER_STAFF}>
    {@render banner()}
    <section class="leaf document">{@render sheet()}</section>
  </ReportPanel>
{:else}
  <article class="document framed">
    {@render banner()}
    {@render sheet()}
    <SchoolFooter note={forFamily ? `${IepPrintText.FOOTER_FAMILY} ${report.student.full_name}.` : IepPrintText.FOOTER_STAFF} />
  </article>
{/if}

<style lang="scss">
  // Dark on white, set for A4 like the sheets the school already uses: bordered tables, a shaded heading row, the serif for the words.
  .framed {
    padding: 5mm;
    border: 1.2mm solid transparent;
    border-image: linear-gradient(90deg, var(--sheet-purple) 0 14.28%, var(--sheet-indigo) 0 28.56%, var(--sheet-blue) 0 42.84%, var(--sheet-green) 0 57.12%, var(--sheet-yellow) 0 71.4%, var(--sheet-orange) 0 85.68%, var(--sheet-red) 0) 1;
  }

  .document {
    print-color-adjust: exact;
    font-family: var(--font-document);
    color: var(--color-text);
    background: var(--color-surface-card);
    font-size: 10pt;
    line-height: 1.45;
  }

  h2,
  th,
  caption {
    font-family: var(--font-body);
  }

  h2 {
    margin: 0;
    font-size: 11pt;
    font-weight: 700;
  }

  // The title of a part: one shaded row across the width, the table of the part under it.
  .band {
    margin: 5mm 0 0;
    break-after: avoid;

    th {
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }

    + table,
    + .photos {
      margin-top: -0.3mm;
    }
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

  td p {
    margin: 0 0 1.5mm;
  }

  td p:last-child {
    margin-bottom: 0;
  }

  .facts th {
    width: 40mm;
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  .unit {
    break-inside: avoid;
  }

  .long {
    margin-top: 4mm;
    margin-bottom: 2mm;
  }

  .goal {
    break-inside: avoid;
  }

  .goal thead th {
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-size: 8.5pt;
    line-height: 1.25;
    white-space: pre-line;
    text-align: center;
  }

  .goal thead .goal-col {
    text-align: left;
    font-size: 10pt;
  }

  .mark-col {
    width: 9mm;
    padding-inline: 1mm;
    text-align: center;
  }

  td.mark-col {
    font-size: 11pt;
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
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  .earlier {
    font-size: 9pt;
  }

  .earlier caption,
  .guide caption,
  .months caption {
    padding: 1.5mm 2.5mm;
    border: 0.3mm solid var(--color-text);
    border-bottom: 0;
    background: var(--color-primary-soft);
    color: var(--color-primary);
    text-align: left;
    font-weight: 700;
  }

  .earlier thead th {
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  .earlier th[scope="row"] {
    width: 34mm;
    font-weight: 400;
  }


  // Every photo is 4:3, two to a row, and none is split across a page.
  .points {
    margin: 0;
    padding-inline-start: 1.3em;
  }

  .photos {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 4mm;
    margin: 0;
    padding: 2.5mm;
    border: 0.3mm solid var(--color-text);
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
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  .notes th {
    background: var(--color-primary-soft);
    color: var(--color-primary);
    break-after: avoid;
  }

  .notes td {
    padding: 2mm 2.5mm 3mm;
  }

  .month-row {
    margin: 2mm 0 1mm;
    font-family: var(--font-body);
    font-weight: 700;
    color: var(--color-primary);
  }

  .earlier .month-row {
    margin: 0;
    background: var(--color-surface-sunken);
  }

  .week-notes {
    break-inside: auto;
  }

  .week-notes .when-col {
    width: 26mm;
    font-weight: 600;
    color: var(--color-text-muted);
  }

  .week-notes .month-row {
    margin: 0;
    background: var(--color-surface-sunken);
  }

  .week-notes tr {
    break-inside: avoid;
  }


  .notes tr {
    break-inside: avoid;
  }

  .signatures {
    margin-top: 6mm;
    break-inside: avoid;

    th {
      width: 50%;
      background: var(--color-primary-soft);
    color: var(--color-primary);
      text-align: center;
    }
  }

  .sign-room {
    height: 22mm;
  }

  // The middle of the semester: the list of goals with the number beside each, and the table of scores by month in the width of its columns.
  .goal-no {
    width: 20mm;
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  .months thead th {
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-size: 8.5pt;
    text-align: center;
  }

  .months thead .goal-col {
    text-align: left;
  }

  .months td.score-col {
    vertical-align: middle;
  }

  .months .month-col {
    width: auto;
    min-width: 23mm;
    padding-inline: 3mm;
    white-space: nowrap;
  }

  .tag-col {
    width: 26mm;
    white-space: nowrap;
  }

  .said {
    break-inside: avoid;
  }

  .points {
    margin: 0 0 4mm;
    padding-inline-start: 5mm;
  }
</style>
