<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import SchoolFooter from "#lib/components/iep/print/SchoolFooter.svelte";
  import { ClassReportStatus, ClassReportText, ReportSheetText, SheetPageText } from "#lib/constants/class-report.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { nameInitials, sheetDate } from "#lib/utils/mid-sheet.ts";
  import { orderedPhotos } from "#lib/utils/class-report-photos.ts";
  import { sheetTables } from "#lib/utils/class-report-sheet.ts";
  import type { ReportSheet } from "#lib/validation/class-report.ts";

  // The report of the month for one student as the school keeps it on paper: the words of the teachers on the first page, and on the next the
  // objectives of each scale in a table with the level of the student checked. The Kop is on each page; a text not yet written says so.
  // For the family the confidential line names the child, and a report that is not yet approved is not marked a draft: only an approved one is shared.
  // `photoPath` is where a photo is read: the staff and the family have their own. Without it the photos are not shown.
  // `screen` sets it in the page, the whole width of it, on the rainbow of the school in a panel, as the Mid Semester report is; the words are laid out the same.
  let { sheet, forFamily = false, screen = false, photoPath }: { sheet: ReportSheet; forFamily?: boolean; screen?: boolean; photoPath?: (photoId: string) => string } = $props();

  const tables = $derived(sheetTables(sheet));
  const photos = $derived(photoPath ? orderedPhotos(sheet.photos) : []);
  const draft = $derived(!forFamily && sheet.status !== ClassReportStatus.APPROVED);
  // The profile of the student as on the cover of the Mid Semester report; a copy kept before it was on the sheet has none.
  const profile = $derived(
    sheet.profile
      ? ([
          [SheetPageText.NAME, sheet.student.full_name],
          [SheetPageText.BIRTH, sheetDate(sheet.profile.birth_date)],
          [SheetPageText.FATHER, sheet.profile.father ?? ""],
          [SheetPageText.MOTHER, sheet.profile.mother ?? ""],
          [SheetPageText.FATHER_CONTACT, sheet.profile.father_phone ?? ""],
          [SheetPageText.MOTHER_CONTACT, sheet.profile.mother_phone ?? ""],
          [SheetPageText.ADDRESS, sheet.profile.address ?? ""],
        ] as const)
      : null,
  );
  const home = $derived([
    { title: ClassReportText.AREAS_OF_GROWTH, text: sheet.areas_of_growth },
    { title: ClassReportText.GOALS_NEXT_MONTH, text: sheet.goals_next_month },
    { title: ClassReportText.CLASSROOM_SUPPORT, text: sheet.classroom_support },
    { title: ClassReportText.PARENTAL_SUPPORT, text: sheet.parental_support },
  ]);
</script>

{#snippet words(text: string)}
  {#if text.trim() !== ""}<p class="words">{text}</p>{:else}<p class="words empty">{ClassReportText.NOT_WRITTEN}</p>{/if}
{/snippet}

<!-- The head of the report as the Mid Semester one has it: the maroon band with the logo, the name of the school and what this is. -->
{#snippet banner()}
  <div class="banner">
    <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} />
    <div>
      <strong>{SCHOOL_LETTERHEAD.NAME.toUpperCase()}</strong>
      <span>{ReportSheetText.LEVELS}</span>
      <b>{ReportSheetText.TITLE} | {sheet.class.name} | {monthLabel(sheet.month)}{draft ? ` | ${ReportSheetText.DRAFT}` : ""}</b>
    </div>
  </div>
  <div class="rainbow" aria-hidden="true"></div>
  {#if profile}
    <div class="profile">
      <div class="facts">
        <h2>{SheetPageText.PROFILE.toUpperCase()}</h2>
        <dl>
          {#each profile as [name, value] (name)}
            <div><dt>{name}</dt><dd>{value}</dd></div>
          {/each}
        </dl>
      </div>
      <div class="circle" aria-hidden="true"><span>{nameInitials(sheet.student.full_name)}</span></div>
    </div>
  {:else}
    <h1>{sheet.student.full_name}</h1>
  {/if}
{/snippet}

{#snippet written()}
  <table class="focus">
    <thead>
      <tr><th scope="col">{ReportSheetText.SUBJECT}</th><th scope="col">{ClassReportText.LEARNING_FOCUS}</th><th scope="col">{ClassReportText.HIGHLIGHT}</th></tr>
    </thead>
    <tbody>
      {#each sheet.subjects as entry (entry.subject.id)}
        <tr>
          <th scope="row">{entry.subject.name}</th>
          <td class:empty={entry.focus.trim() === ""}>{entry.focus.trim() === "" ? ClassReportText.NOT_WRITTEN : entry.focus}</td>
          <td class:empty={entry.highlight.trim() === ""}>{entry.highlight.trim() === "" ? ClassReportText.NOT_WRITTEN : entry.highlight}</td>
        </tr>
      {/each}
    </tbody>
  </table>

  <div class="home">
    {#each home as part (part.title)}
      <section>
        <h3>{part.title}</h3>
        {@render words(part.text)}
      </section>
    {/each}
  </div>
  {#if sheet.closing.trim() !== ""}<p class="closing">{sheet.closing}</p>{/if}
{/snippet}

{#snippet objectives()}
  {#each tables as table (table.scale)}
    <table>
      <thead>
        <tr>
          <th scope="col" class="objective">{ClassReportText.OBJECTIVES}</th>
          {#each table.levels as level (level)}<th scope="col" class="level">{level}</th>{/each}
        </tr>
      </thead>
      {#each table.subjects as subject (subject.name)}
        <tbody>
          <tr><th scope="rowgroup" colspan="4" class="subject">{subject.name}</th></tr>
          {#each subject.objectives as objective (objective.id)}
            <tr>
              <td>{objective.text}</td>
              {#each table.levels as level, index (level)}
                <td class="mark">{#if objective.level === index + 1}<Check size={14} aria-label={level} />{/if}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      {/each}
    </table>
  {/each}
{/snippet}

{#snippet documentation()}
  <h2>{ClassReportText.PHOTOS}</h2>
  <ul class="photos">
    {#each photos as photo (photo.id)}
      <li class:main={photo.is_main}><img src={photoPath!(photo.id)} alt={photo.name} /></li>
    {/each}
  </ul>
{/snippet}

{#if screen}
  <article class="document screen">
    <div class="ground" aria-hidden="true"></div>
    <div class="panel">
      {@render banner()}
      <section class="leaf">{@render written()}</section>
      {#if tables.length > 0}<section class="leaf">{@render objectives()}</section>{/if}
      {#if photoPath && photos.length > 0}<section class="leaf documentation">{@render documentation()}</section>{/if}
      <p class="note">{ReportSheetText.FOOTER} {sheet.student.full_name}.</p>
    </div>
  </article>
{:else}
  <article class="document">
    <section class="page">
      {@render banner()}
      {@render written()}
    </section>
    {#if tables.length > 0}
      <section class="page next">{@render objectives()}</section>
    {/if}
    {#if photoPath && photos.length > 0}
      <section class="page next documentation">{@render documentation()}</section>
    {/if}
    <SchoolFooter note="{ReportSheetText.FOOTER} {sheet.student.full_name}." />
  </article>
{/if}

<style lang="scss">
  // Dark on white, set for A4 like the sheets the school already uses: the serif for the words, bordered tables with a shaded heading row.
  // The border of the sheet is the rainbow of the school, as the pages of the Mid Semester report.
  .document {
    border: 1.2mm solid transparent;
    border-image: linear-gradient(90deg, var(--sheet-purple) 0 14.28%, var(--sheet-indigo) 0 28.56%, var(--sheet-blue) 0 42.84%, var(--sheet-green) 0 57.12%, var(--sheet-yellow) 0 71.4%, var(--sheet-orange) 0 85.68%, var(--sheet-red) 0) 1;
    print-color-adjust: exact;
    font-family: var(--font-document);
    color: var(--color-text);
    background: var(--color-surface-card);
    font-size: 10pt;
    line-height: 1.45;
  }

  // The objectives start on a page of their own, under the Kop again.
  .next {
    break-before: page;
    margin-top: 10mm;
  }

  h1,
  h2,
  th {
    font-family: var(--font-body);
  }

  h1 {
    margin: 0 0 1mm;
    text-align: center;
    font-size: 16pt;
    font-weight: 700;
  }

  h2 {
    margin: 5mm 0 1.5mm;
    color: var(--color-primary);
    font-size: 11pt;
    font-weight: 700;
    break-after: avoid;
  }

  h3 {
    margin: 2.5mm 0 0.5mm;
    font-family: var(--font-body);
    font-size: 10pt;
    font-weight: 700;
    break-after: avoid;
  }

  .words {
    margin: 0 0 2mm;
    text-align: justify;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .empty {
    color: var(--color-text-muted);
    font-style: italic;
  }

  .closing {
    margin: 6mm 0 0;
    text-align: center;
    font-weight: 700;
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

  thead th {
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-weight: 700;
  }

  .level {
    width: 24mm;
    text-align: center;
  }

  .subject {
    color: var(--color-primary);
    font-weight: 700;
  }

  // The photos as the documentation of the IEP lays them: two to a row, none split by a page; the main one across both.
  .photos {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 4mm;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      break-inside: avoid;
    }

    .main {
      grid-column: 1 / -1;
    }

    img {
      display: block;
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
    }
  }

  .mark {
    text-align: center;
    vertical-align: middle;
  }

  tbody {
    break-inside: avoid;
  }

  // On the page: the whole width, on the rainbow, in a panel with the head of a Mid Semester page; the leaves inside are the sheet as it is on paper.
  .screen {
    position: relative;
    box-sizing: border-box;
    width: 100%;
    max-width: 72rem;
    margin: 0 auto;
    overflow: hidden;
    border: 0;
    border-image: none;
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    background: var(--sheet-panel);

    .ground {
      position: absolute;
      inset: 0;
      background: linear-gradient(105deg, var(--sheet-purple) 0 14.28%, var(--sheet-indigo) 0 28.56%, var(--sheet-blue) 0 42.84%, var(--sheet-green) 0 57.12%, var(--sheet-yellow) 0 71.4%, var(--sheet-orange) 0 85.68%, var(--sheet-red) 0);
    }

    .panel {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      margin: var(--space-4);
      padding: var(--space-5);
      border: 1.5px solid var(--sheet-panel-line);
      border-radius: var(--radius-lg);
      background: var(--sheet-panel);
    }

    .leaf {
      padding: var(--space-5);
      border: 1.5px solid var(--color-primary);
      border-radius: var(--radius-md);
      background: var(--color-surface);
    }

    .note {
      margin: 0;
      color: var(--sheet-note);
      font-size: var(--text-sm);
      text-align: center;
    }
  }

  // The head: the maroon band, the rainbow under it, and the profile, as the cover of the Mid Semester report.
  .banner {
    display: flex;
    gap: var(--space-5);
    align-items: center;
    justify-content: center;
    padding: var(--space-4);
    background: var(--color-primary);
    color: var(--color-surface);
    font-family: var(--font-body);
    text-align: center;

    img {
      width: 4.5rem;
      height: auto;
    }

    div {
      display: flex;
      flex-direction: column;
      gap: 0.5mm;
    }

    strong {
      font-size: 16pt;
    }

    span {
      font-size: 8pt;
    }
  }

  .rainbow {
    height: 1.2mm;
    margin-bottom: 4mm;
    background: linear-gradient(90deg, var(--sheet-purple) 0 14.28%, var(--sheet-indigo) 0 28.56%, var(--sheet-blue) 0 42.84%, var(--sheet-green) 0 57.12%, var(--sheet-yellow) 0 71.4%, var(--sheet-orange) 0 85.68%, var(--sheet-red) 0);
  }

  .profile {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-5);
    align-items: center;
    margin-bottom: 4mm;

    @media (max-width: 40rem) {
      grid-template-columns: 1fr;
      justify-items: center;
    }
  }

  .facts {
    width: 100%;

    h2 {
      margin: 0 0 2mm;
      text-decoration: underline;
    }

    dl {
      display: grid;
      gap: 0.6mm;
      margin: 0;
    }

    div {
      display: grid;
      grid-template-columns: 9rem 1fr;
      gap: var(--space-3);
      align-items: center;
    }

    dt {
      padding: 1mm 2mm;
      background: var(--sheet-profile);
      color: var(--color-surface);
      font-size: 9.5pt;
    }

    dd {
      margin: 0;
      color: var(--color-primary);
      font-weight: 700;
    }
  }

  .circle {
    display: grid;
    place-items: center;
    width: 8rem;
    height: 8rem;
    border: 4px solid var(--sheet-gold);
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--sheet-head);
    font-family: var(--font-body);
    font-size: var(--text-2xl);
    font-weight: 700;
  }

  // What the class did and what the student did, a row for each subject.
  .focus {
    th,
    td {
      padding: 2mm 3mm;
    }

    thead th {
      background: var(--color-primary-soft);
      color: var(--color-primary);
      text-align: center;
    }

    tbody th {
      width: 24mm;
      color: var(--color-primary);
      text-align: left;
    }

    td {
      text-align: justify;
      overflow-wrap: anywhere;
    }
  }

  .home {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin: 4mm 0;
    border: 0.3mm solid var(--color-primary);
    break-inside: avoid;

    section {
      padding: 2mm 3mm;
      border: 0.15mm solid var(--color-primary);
    }

    h3 {
      margin: 0 0 0.5mm;
      color: var(--color-primary);
    }

    .words {
      margin: 0;
    }

    @media (max-width: 40rem) {
      grid-template-columns: 1fr;
    }
  }
</style>
