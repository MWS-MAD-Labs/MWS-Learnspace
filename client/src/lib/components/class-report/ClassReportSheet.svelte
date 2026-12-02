<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import SchoolFooter from "#lib/components/iep/print/SchoolFooter.svelte";
  import SchoolLetterhead from "#lib/components/iep/print/SchoolLetterhead.svelte";
  import { ClassReportStatus, ClassReportText, ReportSheetText } from "#lib/constants/class-report.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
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

<!-- A subject is a small heading of its own and its words are the paragraph below it. -->
{#snippet byline(name: string, text: string)}
  <h3>{name}</h3>
  {@render words(text)}
{/snippet}

{#snippet written()}
  <h2>{ClassReportText.LEARNING_FOCUS}</h2>
  {#each sheet.subjects as entry (entry.subject.id)}
    {@render byline(entry.subject.name, entry.focus)}
  {/each}

  <h2>{ClassReportText.HIGHLIGHT}</h2>
  {#each sheet.subjects as entry (entry.subject.id)}
    {@render byline(entry.subject.name, entry.highlight)}
  {/each}

  {#each home as part (part.title)}
    <h2>{part.title}</h2>
    {@render words(part.text)}
  {/each}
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
      <header class="head">
        <div>
          <h1>{sheet.student.full_name}</h1>
          <p class="about">{sheet.class.name} | {monthLabel(sheet.month)}{draft ? ` | ${ReportSheetText.DRAFT}` : ""}</p>
        </div>
        <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} />
      </header>
      <section class="leaf">{@render written()}</section>
      {#if tables.length > 0}<section class="leaf">{@render objectives()}</section>{/if}
      {#if photoPath && photos.length > 0}<section class="leaf documentation">{@render documentation()}</section>{/if}
      <p class="note">{ReportSheetText.FOOTER} {sheet.student.full_name}.</p>
    </div>
  </article>
{:else}
  <article class="document">
    <section class="page">
      <SchoolLetterhead />
      <h1>{sheet.student.full_name}</h1>
      <p class="about">{sheet.class.name} | {monthLabel(sheet.month)}{draft ? ` | ${ReportSheetText.DRAFT}` : ""}</p>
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

  .about {
    margin: 0 0 4mm;
    text-align: center;
    color: var(--color-text-muted);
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

    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      padding: var(--space-3) var(--space-5);
      border-radius: var(--radius-md);
      background: var(--sheet-head);
      text-align: center;

      div {
        flex: 1;
      }

      h1 {
        margin: 0;
        font-size: var(--text-2xl);
        text-shadow: 2px 2px 0 var(--sheet-shadow);
      }

      .about {
        margin: 0;
        font-weight: 700;
      }

      img {
        width: 3.5rem;
        height: auto;
      }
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
</style>
