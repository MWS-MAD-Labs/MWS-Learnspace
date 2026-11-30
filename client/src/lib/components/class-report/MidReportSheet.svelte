<script lang="ts">
  import SchoolFooter from "#lib/components/iep/print/SchoolFooter.svelte";
  import SchoolLetterhead from "#lib/components/iep/print/SchoolLetterhead.svelte";
  import { ClassReportStatus, MidHealthText, MidMtssText, MidReportText, MidSheetText, PILLAR_LABEL, VACCINE_LABEL } from "#lib/constants/class-report.ts";
  import { longDateLabel } from "#lib/utils/school-date.ts";
  import type { MidSheet } from "#lib/validation/mid-report.ts";

  // The report of a student for the Mid Semester as the school keeps it on paper, set like the monthly sheet: the Kop and the profile on the first page, the
  // health, each pillar with its activities and their photos, and the MTSS. A text not yet written says so. `photoPath` is where a photo is read.
  let { sheet, photoPath, mainPhotoPath }: { sheet: MidSheet; photoPath: (subjectId: string, photoId: string) => string; mainPhotoPath: (photoId: string) => string } = $props();

  const draft = $derived(sheet.status !== ClassReportStatus.APPROVED);
  const health = $derived(sheet.health);
  const profile = $derived([
    { label: MidSheetText.NAME, value: sheet.student.full_name },
    { label: MidSheetText.BIRTH, value: sheet.profile.birth_date ? longDateLabel(sheet.profile.birth_date) : "" },
    { label: MidSheetText.FATHER, value: sheet.profile.father ?? "" },
    { label: MidSheetText.MOTHER, value: sheet.profile.mother ?? "" },
    { label: MidSheetText.PHONE, value: sheet.profile.phone ?? "" },
    { label: MidSheetText.ADDRESS, value: sheet.profile.address ?? "" },
  ]);
  const measure = (value: number | null, unit: string) => (value === null ? (health.measures_known ? MidHealthText.NOT_MEASURED : "-") : `${value} ${unit}`);
  const texts = (entry: MidSheet["pillars"][number]["activities"][number]) => [
    { title: MidReportText.LEARNING_FOCUS, text: entry.learning_focus },
    { title: MidReportText.ACCOMPLISHMENTS, text: entry.accomplishments },
    { title: MidReportText.AREAS_OF_GROWTH, text: entry.areas_of_growth },
    { title: MidReportText.CLASSROOM_SUPPORT, text: entry.classroom_support },
    { title: MidReportText.PARENTAL_SUPPORT, text: entry.parental_support },
  ];
</script>

{#snippet words(text: string)}
  {#if text.trim() !== ""}<p class="words">{text}</p>{:else}<p class="words empty">{MidReportText.NOT_WRITTEN}</p>{/if}
{/snippet}

<article class="document">
  <section class="page">
    <SchoolLetterhead />
    <h1>{sheet.student.full_name}</h1>
    <p class="about">{sheet.class.label || sheet.class.name} | {sheet.semester.name}{draft ? ` | ${MidSheetText.DRAFT}` : ""}</p>
    <div class="profile">
      {#if sheet.main_photo}<img class="portrait" src={mainPhotoPath(sheet.main_photo.id)} alt={sheet.main_photo.name} />{/if}
      <table class="facts">
        <tbody>
          {#each profile as row (row.label)}
            <tr><th scope="row">{row.label}</th><td>{row.value}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>

    <h2>{MidHealthText.TITLE}</h2>
    <h3>{MidHealthText.INFO}</h3>
    {@render words(health.health_info)}
    <h3>{MidHealthText.DIET}</h3>
    {@render words(health.dietary_habits)}
    <table class="grid">
      <tbody>
        <tr><th scope="row">{MidHealthText.HEIGHT}</th><td>{measure(health.height_cm, "cm")}</td><th scope="row">{MidHealthText.WITH_PERMISSION}</th><td>{health.attendance.with_permission}</td></tr>
        <tr><th scope="row">{MidHealthText.WEIGHT}</th><td>{measure(health.weight_kg, "kg")}</td><th scope="row">{MidHealthText.WITHOUT_PERMISSION}</th><td>{health.attendance.without_permission}</td></tr>
        <tr><th scope="row">{MidHealthText.BMI}</th><td>{health.bmi ?? "-"}</td><th scope="row">{MidHealthText.SICK}</th><td>{health.attendance.sick}</td></tr>
      </tbody>
    </table>
    <h3>{MidHealthText.VACCINES}</h3>
    <table class="grid">
      <thead><tr><th scope="col">{MidSheetText.VACCINE}</th><th scope="col" class="level">{MidHealthText.HAD}</th><th scope="col" class="level">{MidHealthText.NOT_HAD}</th></tr></thead>
      <tbody>
        {#each health.vaccines as vaccine (vaccine.vaccine_type)}
          <tr><td>{VACCINE_LABEL[vaccine.vaccine_type]}</td><td class="mark">{vaccine.received ? "✓" : ""}</td><td class="mark">{vaccine.received ? "" : "✓"}</td></tr>
        {/each}
      </tbody>
    </table>
  </section>

  {#each sheet.pillars as group (group.pillar)}
    {#each group.activities as entry (entry.subject.id)}
      <section class="page next">
        <SchoolLetterhead />
        <h2>{PILLAR_LABEL[group.pillar]}: {entry.subject.name}</h2>
        {#each texts(entry) as part (part.title)}
          <h3>{part.title}</h3>
          {@render words(part.text)}
        {/each}
        {#if entry.closing.trim() !== ""}<p class="closing">{entry.closing}</p>{/if}
        {#if entry.photos.length > 0}
          <h3>{MidReportText.GALLERY}</h3>
          <ul class="photos">
            {#each entry.photos as photo (photo.id)}
              <li><img src={photoPath(entry.subject.id, photo.id)} alt={photo.name} /></li>
            {/each}
          </ul>
        {/if}
      </section>
    {/each}
  {/each}

  <section class="page next">
    <SchoolLetterhead />
    <h2>{MidMtssText.TITLE}</h2>
    <h3>{MidMtssText.BASELINE}</h3>
    <table class="grid">
      <thead>
        <tr><th scope="col">{MidMtssText.AREA}</th><th scope="col">{MidMtssText.BAND}</th><th scope="col">{MidMtssText.TIER}</th><th scope="col">{MidMtssText.FOCUS}</th><th scope="col">{MidMtssText.CHECK}</th></tr>
      </thead>
      <tbody>
        {#each sheet.mtss.foundational as row (row.area)}
          <tr><td>{row.area}</td><td>{row.band}</td><td>{row.tier}</td><td>{row.focus_skill}</td><td>{row.progress_check}</td></tr>
        {/each}
      </tbody>
    </table>
    <h3>{MidMtssText.PLAN}</h3>
    {#if sheet.mtss.plan.length === 0}
      <p class="words empty">{MidMtssText.NO_PLAN}</p>
    {:else}
      <table class="grid">
        <thead>
          <tr><th scope="col">{MidMtssText.AREA}</th><th scope="col">{MidMtssText.TIER}</th><th scope="col">{MidMtssText.STRATEGIES}</th><th scope="col">{MidMtssText.GOAL}</th></tr>
        </thead>
        <tbody>
          {#each sheet.mtss.plan as row (row.area)}
            <tr><td>{row.area}</td><td>{row.tier}</td><td>{row.strategies}</td><td>{row.short_term_goal}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <p class="words">{MidMtssText.NEXT_CHECK_IN}: {sheet.mtss.next_check_in ? longDateLabel(sheet.mtss.next_check_in) : MidMtssText.NOT_SET}</p>
  </section>
  <SchoolFooter note="{MidSheetText.FOOTER} {sheet.student.full_name}." />
</article>

<style lang="scss">
  // Dark on white, set for A4 like the monthly sheet: the serif for the words, bordered tables with a shaded heading row.
  .document {
    print-color-adjust: exact;
    font-family: var(--font-document);
    color: var(--color-text);
    background: var(--color-surface-card);
    font-size: 10pt;
    line-height: 1.45;
  }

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

  .profile {
    display: flex;
    align-items: flex-start;
    gap: 5mm;
    margin-bottom: 4mm;
  }

  .portrait {
    flex: none;
    width: 32mm;
    aspect-ratio: 1;
    border-radius: 50%;
    object-fit: cover;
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

  .facts th,
  .grid tbody th {
    width: 32mm;
    color: var(--color-primary);
    font-weight: 700;
  }

  .level {
    width: 20mm;
    text-align: center;
  }

  .mark {
    text-align: center;
  }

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

    img {
      display: block;
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
    }
  }

  tbody {
    break-inside: avoid;
  }
</style>
