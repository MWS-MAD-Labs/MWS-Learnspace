<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import { STRIPES, stripePolygon } from "#lib/utils/mid-sheet.ts";
  import SchoolFooter from "#lib/components/iep/print/SchoolFooter.svelte";
  import SchoolLetterhead from "#lib/components/iep/print/SchoolLetterhead.svelte";
  import { ClassReportStatus, ClassReportText, ReportSheetText } from "#lib/constants/class-report.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { orderedPhotos } from "#lib/utils/class-report-photos.ts";
  import { sheetCards } from "#lib/utils/class-report-sheet.ts";
  import type { ReportSheet } from "#lib/validation/class-report.ts";

  // The report of the month for one student as the school keeps it on paper: the words of the teachers on the first page, and on the next the
  // objectives of each scale in a table with the level of the student checked. The Kop is on each page; a text not yet written says so.
  // For the family the confidential line names the child, and a report that is not yet approved is not marked a draft: only an approved one is shared.
  // `photoPath` is where a photo is read: the staff and the family have their own. Without it the photos are not shown.
  // `screen` lays it out for the page, the whole width of it, as the Mid Semester report is: on the stripes, in a panel, the subjects in two columns; the A4 sheet is
  // for print and for the staff.
  let { sheet, forFamily = false, screen = false, photoPath }: { sheet: ReportSheet; forFamily?: boolean; screen?: boolean; photoPath?: (photoId: string) => string } = $props();

  const cards = $derived(sheetCards(sheet));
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

{#snippet parts()}
  {#each cards as card (card.id)}
    <section class="card" aria-label={card.name}>
      <header>
        <h3>{card.name}</h3>
        {#if card.objectives.length > 0}<ul class="scale">{#each card.levels as level (level)}<li>{level}</li>{/each}</ul>{/if}
      </header>
      <p class="said"><strong>{ClassReportText.LEARNING_FOCUS}</strong> {card.focus.trim() !== "" ? card.focus : ClassReportText.NOT_WRITTEN}</p>
      <p class="said"><strong>{ClassReportText.HIGHLIGHT}</strong> {card.highlight.trim() !== "" ? card.highlight : ClassReportText.NOT_WRITTEN}</p>
      {#if card.objectives.length > 0}
        <table aria-label="{card.name}: {ClassReportText.OBJECTIVES}">
          <tbody>
            {#each card.objectives as objective (objective.id)}
              <tr>
                <td>{objective.text}</td>
                {#each card.levels as level, index (level)}
                  <td class="mark">{#if objective.level === index + 1}<Check size={14} aria-label={level} />{/if}</td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>
  {/each}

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

{#snippet gallery()}
  <ul class="photos">
    {#each photos as photo (photo.id)}
      <li class:main={photo.is_main}><img src={photoPath!(photo.id)} alt={photo.name} /></li>
    {/each}
  </ul>
{/snippet}

{#if screen}
  <article class="document screen">
    <div class="ground" aria-hidden="true">{#each STRIPES as stripe, index (stripe)}<span style:background="var(--sheet-{stripe})" style:clip-path={stripePolygon(index)}></span>{/each}</div>
    <div class="panel">
      <header class="head">
        <div>
          <h1>{sheet.student.full_name}</h1>
          <p class="about">{sheet.class.name} | {monthLabel(sheet.month)}{draft ? ` | ${ReportSheetText.DRAFT}` : ""}</p>
        </div>
        <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} />
      </header>
      <div class="body">{@render parts()}</div>
      {#if photoPath && photos.length > 0}
        <section class="documentation">
          <h2>{ClassReportText.PHOTOS}</h2>
          {@render gallery()}
        </section>
      {/if}
      <p class="note">{ReportSheetText.FOOTER} {sheet.student.full_name}.</p>
    </div>
  </article>
{:else}
<article class="document">
  <section class="page">
    <SchoolLetterhead />
    <h1>{sheet.student.full_name}</h1>
    <p class="about">{sheet.class.name} | {monthLabel(sheet.month)}{draft ? ` | ${ReportSheetText.DRAFT}` : ""}</p>

    <div class="stripes" aria-hidden="true">{#each STRIPES as stripe (stripe)}<span style:background="var(--sheet-{stripe})"></span>{/each}</div>

    {@render parts()}
  </section>
  {#if photoPath && photos.length > 0}
    <section class="page next documentation">
      <h2>{ClassReportText.PHOTOS}</h2>
      {@render gallery()}
    </section>
  {/if}
  <SchoolFooter note="{ReportSheetText.FOOTER} {sheet.student.full_name}." />
</article>
{/if}

<style lang="scss">
  // Dark on white, set for A4 like the sheets the school already uses: the serif for the words, bordered tables with a shaded heading row.
  .document {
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
  h2 {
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

  td {
    padding: 1.5mm 2.5mm;
    border: 0.3mm solid var(--color-text);
    text-align: left;
    vertical-align: top;
  }

  .stripes {
    display: flex;
    height: 1.2mm;
    margin-bottom: 4mm;

    span {
      flex: 1;
    }
  }

  // A subject: its name over the names of its levels, what the class did and what the student did, then the objectives with the level marked.
  .card {
    margin-bottom: 4mm;
    border: 0.3mm solid var(--color-text);
    break-inside: avoid;

    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }

    h3 {
      margin: 0;
      padding: 1.5mm 2.5mm;
      font-size: 11pt;
    }

    table {
      margin: 0;
    }
  }

  .scale {
    display: flex;
    margin: 0;
    padding: 0;
    list-style: none;
    font-family: var(--font-body);
    font-weight: 700;

    li {
      width: 24mm;
      padding: 1.5mm 0;
      text-align: center;
    }
  }

  .said {
    margin: 0;
    padding: 1.5mm 2.5mm;
    border-top: 0.3mm solid var(--color-text);
    text-align: justify;
    overflow-wrap: anywhere;

    strong {
      color: var(--color-primary);
    }
  }

  .home {
    display: grid;
    grid-template-columns: 1fr 1fr;
    break-inside: avoid;
    border: 0.3mm solid var(--color-primary);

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

  // On the page: the whole width, on the stripes, in a panel with the head of a Mid Semester page.
  .screen {
    --u: calc(100cqw / 792);
    position: relative;
    container-type: inline-size;
    max-width: 72rem;
    margin: 0 auto;
    overflow: hidden;
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    background: var(--sheet-panel);

    .ground {
      position: absolute;
      inset: 0;

      span {
        position: absolute;
        inset: 0;
      }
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

    .body {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-4);
      align-items: start;

      @media (max-width: 48rem) {
        grid-template-columns: 1fr;
      }
    }

    .card {
      margin: 0;
      background: var(--color-surface);
    }

    // The words about the student and the closing run across both columns.
    .home,
    .closing {
      grid-column: 1 / -1;
    }

    .home {
      grid-template-columns: repeat(4, 1fr);
      background: var(--color-surface);

      @media (max-width: 64rem) {
        grid-template-columns: 1fr 1fr;
      }

      @media (max-width: 40rem) {
        grid-template-columns: 1fr;
      }
    }

    .photos {
      grid-template-columns: repeat(3, 1fr);

      .main {
        grid-column: 1 / -1;
      }

      @media (max-width: 40rem) {
        grid-template-columns: 1fr;
      }
    }

    .note {
      margin: 0;
      color: var(--sheet-note);
      font-size: var(--text-sm);
      text-align: center;
    }
  }

  .mark {
    text-align: center;
    vertical-align: middle;
  }

  tbody {
    break-inside: avoid;
  }
</style>
