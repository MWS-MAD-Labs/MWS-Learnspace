<script lang="ts">
  import { Check } from "@lucide/svelte";
  import ReportBanner from "./ReportBanner.svelte";
  import ReportPanel from "./ReportPanel.svelte";
  import SchoolFooter from "#lib/components/iep/print/SchoolFooter.svelte";
  import { ClassReportStatus, ClassReportText, ReportSheetText, SheetPageText } from "#lib/constants/class-report.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { nameInitials, sheetDate } from "#lib/utils/mid-sheet.ts";
  import { orderedPhotos } from "#lib/utils/class-report-photos.ts";
  import { sheetTables } from "#lib/utils/class-report-sheet.ts";
  import { composeLearningFocus, flowingParagraphs, readsAsOneText } from "#lib/utils/learning-focus.ts";
  import { appPath } from "#lib/utils/app-path.ts";
  import type { ReportSheet } from "#lib/validation/class-report.ts";

  // The report of the month for one student as the school keeps it on paper: the words of the teachers on the first page, and on the next the
  // objectives of each scale in a table with the level of the student checked. The Kop is on each page; a text not yet written says so.
  // For the family the confidential line names the child, and a report that is not yet approved is not marked a draft: only an approved one is shared.
  // `photoPath` is where a photo is read: the staff and the family have their own. Without it the photos are not shown.
  // `screen` sets it in the page, the whole width of it, on the rainbow of the school in a panel, as the Mid Semester report is. There the profile is left
  // out: the student is in the Kop on the left, and the words are the same.
  let { sheet, forFamily = false, screen = false, photoPath }: { sheet: ReportSheet; forFamily?: boolean; screen?: boolean; photoPath?: (photoId: string) => string } = $props();

  const tables = $derived(sheetTables(sheet));
  // A month written with a general focus reads as one text, then the highlights a subject wrote on its own; the months before keep the table.
  const oneText = $derived(readsAsOneText(sheet.focus_general));
  const focus = $derived(composeLearningFocus(sheet.focus_general ?? "", sheet.subjects.map((entry) => ({ name: entry.subject.name, focus: entry.focus }))));
  const highlights = $derived((sheet.highlights ?? "").trim());
  const ownHighlights = $derived(sheet.subjects.filter((entry) => entry.highlight.trim() !== ""));
  const photos = $derived(photoPath ? orderedPhotos(sheet.photos) : []);
  const draft = $derived(!forFamily && sheet.status !== ClassReportStatus.APPROVED);
  const heading = $derived(`${ReportSheetText.TITLE} | ${sheet.class.name} | ${monthLabel(sheet.month)}${draft ? ` | ${ReportSheetText.DRAFT}` : ""}`);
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
  {#if text.trim() !== ""}
    {#each flowingParagraphs(text) as part, index (index)}<p class="words">{part}</p>{/each}
  {:else}<p class="words empty">{ClassReportText.NOT_WRITTEN}</p>{/if}
{/snippet}

{#snippet who()}
  <div class="who">
    <div class="circle small" aria-hidden="true"><span>{nameInitials(sheet.student.full_name)}</span></div>
    <h2 class="name">{sheet.student.full_name}</h2>
  </div>
{/snippet}

{#snippet banner()}
  <ReportBanner title={heading} />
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

{#snippet learning()}
  {#if oneText}
  <section class="learning">
    <h3>{ClassReportText.LEARNING_FOCUS}</h3>
    {#each focus as block, index (index)}{@render words(block.text)}{/each}
    {#if highlights !== "" || ownHighlights.length > 0}
      <h3>{ClassReportText.HIGHLIGHT}</h3>
      {#if highlights !== ""}{@render words(highlights)}{/if}
      {#each ownHighlights as entry (entry.subject.id)}<p class="words"><strong>{entry.subject.name}:</strong> {flowingParagraphs(entry.highlight).join(" ")}</p>{/each}
    {/if}
  </section>
  {:else}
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
  {#if highlights !== ""}
    <section class="learning">
      <h3>{ClassReportText.HIGHLIGHT}</h3>
      {@render words(highlights)}
    </section>
  {/if}
  {/if}
{/snippet}

{#snippet homeParts()}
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

{#snippet written()}
  {@render learning()}
  {@render homeParts()}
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
  <h3 class="photos-title">{ClassReportText.PHOTOS}</h3>
  <ul class="photos">
    {#each photos as photo (photo.id)}
      <li class:main={photo.is_main}><img src={appPath(photoPath!(photo.id))} alt={photo.name} /></li>
    {/each}
  </ul>
{/snippet}

{#if screen}
  <ReportPanel>
    <ReportBanner title={heading} side={who} />
    <section class="leaf">
      {@render learning()}
      {@render homeParts()}
    </section>
    {#if tables.length > 0}<section class="leaf">{@render objectives()}</section>{/if}
    {#if photoPath && photos.length > 0}<section class="leaf documentation">{@render documentation()}</section>{/if}
  </ReportPanel>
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
    <SchoolFooter />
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

  // The titles of the parts (Learning Focus, Areas of Growth and the rest) read above the words.
  h3 {
    margin: 2.5mm 0 0.5mm;
    font-family: var(--font-body);
    font-size: 12.5pt;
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

  // Each subject of the objectives opens on a shaded row under a heavy line, so its objectives are not read as those of the one before.
  .subject {
    background: var(--color-surface-sunken);
    color: var(--color-primary);
    font-weight: 700;
  }

  tbody + tbody .subject {
    border-top: 0.8mm solid var(--color-primary);
  }

  // The title of the photos the same size and colour as the titles of the other parts.
  .photos-title {
    margin: 0 0 2mm;
    color: var(--color-primary);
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

  // The learning focus of the month as one text.
  .learning {
    margin: 4mm 0;
    break-inside: auto;

    h3 {
      margin: 0 0 1mm;
      color: var(--color-primary);
    }

    .words + h3 {
      margin-top: 3mm;
    }
  }

  // What comes next for the student, a titled paragraph each, as the learning focus reads.
  .home {
    margin: 4mm 0;

    section + section {
      margin-top: 3mm;
    }

    h3 {
      margin: 0 0 1mm;
      color: var(--color-primary);
    }

    .words {
      margin: 0;
    }

    .words + .words {
      margin-top: 2mm;
    }
  }

  // On screen the student is in the Kop on the left, the name under the photo; the learning focus opens the report below across the whole width.
  .who {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    max-width: 10rem;
  }

  .small {
    width: 5rem;
    height: 5rem;
    border-width: 3px;
    font-size: var(--text-xl);
  }

  // Gold as the ring of the photo, so the name reads apart from the white of the Kop.
  .name {
    margin: 0;
    color: var(--sheet-gold);
    font-size: var(--text-base);
    text-align: center;
    overflow-wrap: anywhere;
  }
</style>
