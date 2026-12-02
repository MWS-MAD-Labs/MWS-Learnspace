<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { MidPhotoSlot } from "#lib/constants/api.ts";
  import { ClassReportStatus, MidReportText, PERIOD_KIND_CONFIG, PILLAR_LABEL, PeriodKind, ReportPillar, SheetPageText, VACCINE_LABEL, Vaccine } from "#lib/constants/class-report.ts";
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import { galleryLayout, nameInitials, sheetDate } from "#lib/utils/mid-sheet.ts";
  import type { MidSheet } from "#lib/validation/mid-report.ts";

  // The Mid Semester or the Semester report of a student as the school keeps it on paper, in the page: the same pages as the PDF, in the same order (the cover,
  // the philosophy, the main photo, the health, the activities with their gallery, and the MTSS), on the same stripes, each page a panel with its head and a frame.
  // It is made from the same copy as the PDF, so what is read here is what is downloaded. A page is a landscape sheet on a wide screen and a card on a narrow one.
  // `photoPath` says where a photo is read: the formal and the main photo by their slot, those of an activity by it; the staff and the family have their own.
  type Part = { slot: MidPhotoSlot } | { subjectId: string };
  let { sheet, forFamily = false, photoPath }: { sheet: MidSheet; forFamily?: boolean; photoPath?: (photo: { id: string }, part: Part) => string } = $props();

  const kind = $derived(sheet.semester.kind ?? PeriodKind.MID_SEMESTER);
  const title = $derived(PERIOD_KIND_CONFIG[kind].title);
  // A report that is not yet approved is marked a draft for the staff; the family only has approved ones.
  const draft = $derived(!forFamily && sheet.status !== ClassReportStatus.APPROVED);
  const first = $derived(sheet.student.nick_name || sheet.student.full_name.split(/\s+/)[0] || "");
  const philosophy = $derived(["Health", ...Object.values(ReportPillar).map((pillar) => PILLAR_LABEL[pillar])]);
  const stripes = ["purple", "indigo", "blue", "green", "yellow", "orange", "red"] as const;
  const profile = $derived([
    [SheetPageText.NAME, sheet.student.full_name],
    [SheetPageText.BIRTH, sheetDate(sheet.profile.birth_date)],
    [SheetPageText.FATHER, sheet.profile.father ?? ""],
    [SheetPageText.MOTHER, sheet.profile.mother ?? ""],
    [SheetPageText.FATHER_CONTACT, sheet.profile.father_phone ?? ""],
    [SheetPageText.MOTHER_CONTACT, sheet.profile.mother_phone ?? ""],
    [SheetPageText.ADDRESS, sheet.profile.address ?? ""],
  ] as const);
  const health = $derived(sheet.health);
  const measure = (value: number | null, unit: string) => (value === null ? (health.measures_known ? "" : SheetPageText.NOT_KNOWN) : `${value} ${unit}`);
  const vaccines = Object.values(Vaccine);
  const received = (type: Vaccine) => health.vaccines.find((entry) => entry.vaccine_type === type)?.received ?? false;
  const SECTIONS = [
    [MidReportText.LEARNING_FOCUS, "learning_focus"],
    [MidReportText.ACCOMPLISHMENTS, "accomplishments"],
    [MidReportText.AREAS_OF_GROWTH, "areas_of_growth"],
    [MidReportText.CLASSROOM_SUPPORT, "classroom_support"],
    [MidReportText.PARENTAL_SUPPORT, "parental_support"],
    [null, "closing"],
  ] as const;
</script>

{#snippet head(headline: string, subtitle: string | null)}
  <header class="head">
    <img src={SCHOOL_LOGO_PATH} alt="" />
    <div class="titles">
      <h2>{headline}</h2>
      {#if subtitle}<p>{subtitle}</p>{/if}
    </div>
  </header>
{/snippet}

{#snippet panel(label: string, body: import("svelte").Snippet)}
  <section class="page" aria-label={label}>
    <div class="ground" aria-hidden="true">{#each stripes as stripe (stripe)}<span style:background="var(--sheet-{stripe})"></span>{/each}</div>
    <div class="panel">{@render body()}</div>
  </section>
{/snippet}

<div class="sheet">
  <!-- The cover -->
  {#snippet cover()}
    <div class="banner">
      <img src={SCHOOL_LOGO_PATH} alt="" />
      <div>
        <strong>{SCHOOL_LETTERHEAD.NAME.toUpperCase()}</strong>
        <span>KINDERGARTEN | ELEMENTARY | JUNIOR HIGH</span>
        <b>{title} {sheet.semester.position} | {sheet.class.label}{draft ? ` | ${SheetPageText.DRAFT}` : ""}</b>
      </div>
    </div>
    <div class="profile">
      <div class="facts">
        <h3>{SheetPageText.PROFILE}</h3>
        <dl>
          {#each profile as [label, value] (label)}
            <div><dt>{label}</dt><dd>{value}</dd></div>
          {/each}
        </dl>
      </div>
      <div class="circle">
        {#if sheet.formal_photo && photoPath}<img src={photoPath(sheet.formal_photo, { slot: MidPhotoSlot.FORMAL })} alt={sheet.student.full_name} />{:else}<span>{nameInitials(sheet.student.full_name)}</span>{/if}
      </div>
    </div>
    <footer class="footer">{SCHOOL_LETTERHEAD.ADDRESS_LINES.join(", ")} | {SCHOOL_LETTERHEAD.PHONE} | {SCHOOL_LETTERHEAD.WEBSITE}</footer>
  {/snippet}
  {@render panel(SheetPageText.PROFILE, cover)}

  <!-- Our Philosophy -->
  {#snippet philosophyPage()}
    {@render head(SheetPageText.PHILOSOPHY_TITLE, null)}
    <div class="philosophy">
      <div class="disc"><span>{SheetPageText.PHILOSOPHY_WORD.toUpperCase()}</span></div>
      <ul>
        {#each philosophy as name, index (name)}
          <li style:background="var(--sheet-{stripes[index % stripes.length]})" class:dark={stripes[index % stripes.length] === "yellow"}>{name.toUpperCase()}</li>
        {/each}
      </ul>
    </div>
    <p class="note">{SheetPageText.PHILOSOPHY_NOTE}</p>
  {/snippet}
  {@render panel(SheetPageText.PHILOSOPHY_TITLE, philosophyPage)}

  <!-- Life @ Millennia WS -->
  {#if sheet.main_photo}
    {#snippet life()}
      {@render head(SheetPageText.LIFE, null)}
      {#if photoPath}<img class="large" src={photoPath(sheet.main_photo!, { slot: MidPhotoSlot.SIGNATURE })} alt={SheetPageText.LIFE} />{:else}<p class="note">{SheetPageText.NO_PHOTO}</p>{/if}
    {/snippet}
    {@render panel(SheetPageText.LIFE, life)}
  {/if}

  <!-- Health -->
  {#snippet healthPage()}
    {@render head("Health", null)}
    <div class="health">
      <div class="notes">
        <h3>{SheetPageText.HEALTH_INFO}</h3>
        <p class="box" class:empty={health.health_info.trim() === ""}>{health.health_info.trim() === "" ? MidReportText.NOT_WRITTEN : health.health_info}</p>
        <h3>{SheetPageText.DIET}</h3>
        <p class="box" class:empty={health.dietary_habits.trim() === ""}>{health.dietary_habits.trim() === "" ? MidReportText.NOT_WRITTEN : health.dietary_habits}</p>
      </div>
      <div class="numbers">
        <dl class="rows">
          <div><dt>Height</dt><dd>{measure(health.height_cm, "cm")}</dd></div>
          <div><dt>Weight</dt><dd>{measure(health.weight_kg, "kg")}</dd></div>
          <div><dt>BMI</dt><dd>{health.bmi === null ? "" : health.bmi}</dd></div>
        </dl>
        <h3>{SheetPageText.ATTENDANCE}</h3>
        <dl class="rows">
          <div><dt>With Permission</dt><dd>{health.attendance.with_permission}</dd></div>
          <div><dt>Without Permission</dt><dd>{health.attendance.without_permission}</dd></div>
          <div><dt>Sick</dt><dd>{health.attendance.sick}</dd></div>
        </dl>
        <h3>{SheetPageText.VACCINATION}</h3>
        <table class="vaccines">
          <thead><tr><th scope="col">{SheetPageText.VACCINES}</th><th scope="col">{SheetPageText.YES}</th><th scope="col">{SheetPageText.NO}</th></tr></thead>
          <tbody>
            {#each vaccines as type (type)}
              <tr><th scope="row">{VACCINE_LABEL[type]}</th><td>{#if received(type)}<Check size={16} aria-label={SheetPageText.YES} />{/if}</td><td>{#if !received(type)}<Check size={16} aria-label={SheetPageText.NO} />{/if}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/snippet}
  {@render panel("Health", healthPage)}

  <!-- The activities, each with its gallery -->
  {#each sheet.pillars as group (group.pillar)}
    {#each group.activities as activity (activity.subject.id)}
      {#snippet activityPage()}
        {@render head(PILLAR_LABEL[group.pillar], activity.subject.name)}
        <div class="text">
          {#each SECTIONS as [name, field] (field)}
            {@const value = activity[field].trim()}
            {#if !(field === "closing" && value === "")}
              {#if name}<h3>{name}</h3>{/if}
              <p class:empty={value === ""}>{value === "" ? MidReportText.NOT_WRITTEN : value}</p>
            {/if}
          {/each}
        </div>
      {/snippet}
      {@render panel(`${PILLAR_LABEL[group.pillar]}: ${activity.subject.name}`, activityPage)}
      {#if activity.photos.length > 0 && photoPath}
        {#snippet galleryPage()}
          {@render head(SheetPageText.GALLERY, activity.subject.name)}
          <div class="gallery {galleryLayout(activity.photos.length)}">
            {#each activity.photos as photo (photo.id)}<img src={photoPath(photo, { subjectId: activity.subject.id })} alt="{activity.subject.name}: {photo.name}" />{/each}
          </div>
        {/snippet}
        {@render panel(`${SheetPageText.GALLERY}: ${activity.subject.name}`, galleryPage)}
      {/if}
    {/each}
  {/each}

  <!-- The MTSS -->
  {#snippet baseline()}
    {@render head(SheetPageText.MTSS_BASELINE, null)}
    <div class="scroll">
      <table class="grid">
        <thead><tr><th scope="col">{SheetPageText.MTSS_FOUNDATIONAL}</th><th scope="col">{SheetPageText.MTSS_BAND}</th><th scope="col">{SheetPageText.MTSS_TIER}</th><th scope="col">{SheetPageText.MTSS_FOCUS}</th><th scope="col">{SheetPageText.MTSS_CHECK}</th></tr></thead>
        <tbody>
          {#each sheet.mtss.foundational as row (row.area)}
            <tr><td>{row.area}</td><td>{row.band}</td><td>{row.tier}</td><td>{row.focus_skill}</td><td>{row.progress_check}</td></tr>
          {:else}
            <tr><td colspan="5" class="empty">{SheetPageText.MTSS_NONE}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="note">Given below is the MTSS Support Plan for {first}</p>
  {/snippet}
  {@render panel(SheetPageText.MTSS_BASELINE, baseline)}
  {#snippet plan()}
    {@render head(SheetPageText.MTSS_PLAN, null)}
    <div class="scroll">
      <table class="grid">
        <thead><tr><th scope="col">{SheetPageText.MTSS_FOUNDATIONAL}</th><th scope="col">{SheetPageText.MTSS_TIER}</th><th scope="col">{SheetPageText.MTSS_STRATEGIES}</th><th scope="col">{SheetPageText.MTSS_GOAL}</th></tr></thead>
        <tbody>
          {#each sheet.mtss.plan as row (row.area)}
            <tr><td>{row.area}</td><td>{row.tier}</td><td>{row.strategies}</td><td>{row.short_term_goal}</td></tr>
          {:else}
            <tr><td colspan="4" class="empty">{SheetPageText.MTSS_NONE}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="note"><strong>{SheetPageText.NEXT_CHECK_IN}</strong> : {sheet.mtss.next_check_in ? sheetDate(sheet.mtss.next_check_in) : SheetPageText.NOT_SET}</p>
  {/snippet}
  {@render panel(SheetPageText.MTSS_PLAN, plan)}
</div>

<style lang="scss">
  .sheet {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    color: var(--color-primary);
    font-family: var(--font-body);
  }

  // A page: the stripes behind and a panel in front, landscape like the PDF; it grows when its words are many.
  .page {
    position: relative;
    aspect-ratio: 792 / 612;
    overflow: hidden;
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);

    @media (max-width: 40rem) {
      aspect-ratio: auto;
    }
  }

  .ground {
    position: absolute;
    inset: 0;
    display: flex;

    span {
      flex: 1;
    }
  }

  .panel {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    box-sizing: border-box;
    min-height: calc(100% - 2 * var(--space-4));
    margin: var(--space-4);
    padding: var(--space-5);
    border: 1.5px solid var(--sheet-panel-line);
    border-radius: var(--radius-lg);
    background: var(--sheet-panel);

    @media (max-width: 40rem) {
      margin: var(--space-2);
      padding: var(--space-4);
    }
  }

  .head {
    display: flex;
    gap: var(--space-4);
    align-items: center;
    padding-bottom: var(--space-3);
    border-bottom: 2px solid var(--color-primary);

    img {
      width: 3.5rem;
      height: auto;
    }
  }

  .titles {
    flex: 1;
    text-align: center;

    h2,
    p {
      margin: 0;
    }

    h2 {
      font-size: var(--text-xl);
    }
  }

  h3 {
    margin: var(--space-2) 0 var(--space-1);
    font-size: var(--text-md);
  }

  p {
    margin: 0;
  }

  .empty {
    color: var(--color-text-muted);
    font-style: italic;
  }

  .note {
    text-align: center;
    font-size: var(--text-sm);
  }

  // The cover
  .banner {
    display: flex;
    gap: var(--space-5);
    align-items: center;
    justify-content: center;
    padding: var(--space-5);
    border-radius: var(--radius-lg);
    background: var(--color-primary);
    color: var(--color-surface);
    text-align: center;

    img {
      width: 5rem;
      height: auto;
    }

    div {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    strong {
      font-size: var(--text-xl);
    }
  }

  .profile {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-5);
    align-items: center;

    @media (max-width: 40rem) {
      grid-template-columns: 1fr;
      justify-items: center;
    }
  }

  .facts {
    width: 100%;

    h3 {
      font-size: var(--text-lg);
      text-decoration: underline;
    }

    dl {
      display: grid;
      gap: var(--space-1);
      margin: 0;
    }

    div {
      display: grid;
      grid-template-columns: 9rem 1fr;
      gap: var(--space-2);
      align-items: center;
    }

    dt {
      padding: var(--space-1) var(--space-2);
      background: var(--sheet-profile);
      color: var(--color-surface);
      font-size: var(--text-sm);
    }

    dd {
      margin: 0;
      font-weight: 700;
    }
  }

  .circle {
    display: grid;
    place-items: center;
    width: 12rem;
    height: 12rem;
    overflow: hidden;
    border: 6px solid var(--sheet-gold);
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--color-text-muted);
    font-size: var(--text-2xl);
    font-weight: 700;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .footer {
    margin-top: auto;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--sheet-orange);
    color: var(--color-surface);
    font-size: var(--text-xs);
    text-align: center;
  }

  // Our Philosophy
  .philosophy {
    display: grid;
    grid-template-columns: 1fr 1.4fr;
    gap: var(--space-5);
    align-items: center;

    @media (max-width: 40rem) {
      grid-template-columns: 1fr;
    }

    ul {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      padding: var(--space-2) var(--space-4);
      border-radius: var(--radius-lg);
      color: var(--color-surface);
      font-weight: 700;
      text-align: center;
    }

    .dark {
      color: var(--color-primary);
    }
  }

  .disc {
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    max-width: 14rem;
    margin: 0 auto;
    width: 100%;
    border-radius: 50%;
    background: var(--color-primary);
    color: var(--color-surface);
    font-size: var(--text-lg);
    font-weight: 700;
  }

  // Life
  .large {
    display: block;
    width: 100%;
    max-height: 30rem;
    margin: 0 auto;
    object-fit: contain;
  }

  // Health
  .health {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-5);

    @media (max-width: 40rem) {
      grid-template-columns: 1fr;
    }
  }

  .box {
    min-height: 6rem;
    padding: var(--space-3);
    border: 1.2px solid var(--color-primary);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: var(--text-sm);
  }

  .rows {
    display: grid;
    gap: var(--space-1);
    margin: 0;

    div {
      display: grid;
      grid-template-columns: 1fr 9rem;
      gap: var(--space-2);
      align-items: center;
    }

    dt {
      font-weight: 700;
    }

    dd {
      margin: 0;
      padding: var(--space-1) var(--space-2);
      border: 1.2px solid var(--color-primary);
      background: var(--color-surface);
      color: var(--color-text);
      font-size: var(--text-sm);
    }
  }

  .vaccines,
  .grid {
    width: 100%;
    border-collapse: collapse;
    background: var(--color-surface);
    color: var(--color-text);
    font-size: var(--text-sm);

    th,
    td {
      padding: var(--space-1) var(--space-2);
      border: 1.2px solid var(--color-primary);
      text-align: left;
    }

    td {
      text-align: center;
    }
  }

  .grid {
    td {
      text-align: left;
    }

    thead th {
      background: var(--sheet-red);
      color: var(--color-surface);
      text-align: center;
      opacity: 0.85;
    }
  }

  .scroll {
    overflow-x: auto;
  }

  // An activity
  .text {
    color: var(--color-text);

    p {
      text-align: justify;
    }
  }

  // The gallery
  .gallery {
    display: grid;
    gap: var(--space-2);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: var(--radius-md);
    }

    &.one {
      grid-template-columns: 1fr;
    }

    &.two,
    &.four {
      grid-template-columns: 1fr 1fr;
    }

    &.three {
      grid-template-columns: 1fr 1fr;

      img:last-child {
        grid-column: 2;
        grid-row: 1 / span 2;
      }
    }

    @media (max-width: 40rem) {
      &.two,
      &.three,
      &.four {
        grid-template-columns: 1fr;

        img:last-child {
          grid-column: auto;
          grid-row: auto;
        }
      }
    }
  }
</style>
