<script lang="ts">
  import { Check } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { MidPhotoSlot } from "#lib/constants/api.ts";
  import { ClassReportStatus, MidReportText, PERIOD_KIND_CONFIG, PILLAR_LABEL, PeriodKind, ReportPillar, SheetPageText, VACCINE_LABEL, Vaccine } from "#lib/constants/class-report.ts";
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import { appPath } from "#lib/utils/app-path.ts";
  import { CLOUDS, PROFILE_HEIGHTS, SHEET_WIDTH, STRIPES, VACCINES_PER_TABLE, at, galleryLayout, nameInitials, sheetDate, stripePolygon } from "#lib/utils/mid-sheet.ts";
  import type { MidSheet } from "#lib/validation/mid-report.ts";

  // The Mid Semester or the Semester report of a student as the school keeps it on paper, in the page: the same pages as the PDF, in the same order, drawn in
  // the same places (the PDF is 792 by 612 points and the page scales those points to its width), so the page and the file are one design. It is made from the
  // same copy as the PDF, so what is read here is what is downloaded. On a narrow screen the parts follow one another, as cards, with the same stripes and frames.
  // `photoPath` says where a photo is read: the formal and the main photo by their slot, those of an activity by it; the staff and the family have their own.
  type Part = { slot: MidPhotoSlot } | { subjectId: string } | { eventId: string };
  let { sheet, forFamily = false, photoPath }: { sheet: MidSheet; forFamily?: boolean; photoPath?: (photo: { id: string }, part: Part) => string } = $props();

  const kind = $derived(sheet.semester.kind ?? PeriodKind.MID_SEMESTER);
  const title = $derived(PERIOD_KIND_CONFIG[kind].title);
  // A report that is not yet approved is marked a draft for the staff; the family only has approved ones.
  const draft = $derived(!forFamily && sheet.status !== ClassReportStatus.APPROVED);
  const first = $derived(sheet.student.nick_name || sheet.student.full_name.split(/\s+/)[0] || "");
  const philosophy = $derived(["Health", ...Object.values(ReportPillar).map((pillar) => PILLAR_LABEL[pillar])]);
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
  const tables = [vaccines.slice(0, VACCINES_PER_TABLE), vaccines.slice(VACCINES_PER_TABLE)];
  const received = (type: Vaccine) => health.vaccines.find((entry) => entry.vaccine_type === type)?.received ?? false;
  const SECTIONS = [
    [MidReportText.LEARNING_FOCUS, "learning_focus"],
    [MidReportText.ACCOMPLISHMENTS, "accomplishments"],
    [MidReportText.AREAS_OF_GROWTH, "areas_of_growth"],
    [MidReportText.CLASSROOM_SUPPORT, "classroom_support"],
    [MidReportText.PARENTAL_SUPPORT, "parental_support"],
    [null, "closing"],
  ] as const;
  const healthRows = $derived([
    ["Height", measure(health.height_cm, "cm"), 138],
    ["Weight", measure(health.weight_kg, "kg"), 168],
    ["BMI", health.bmi === null ? "" : String(health.bmi), 198],
    ["With Permission", String(health.attendance.with_permission), 262],
    ["Without Permission", String(health.attendance.without_permission), 292],
    ["Sick", String(health.attendance.sick), 322],
  ] as const);
</script>

<!-- The head of a page of a pillar: the grey band with the title and the logo. -->
{#snippet head(headline: string, subtitle: string | null)}
  <header class="head" class:sub={subtitle !== null}>
    <h2>{headline}</h2>
    {#if subtitle}<p>{subtitle}</p>{/if}
    <img src={SCHOOL_LOGO_PATH} alt="" />
  </header>
{/snippet}

<!-- A page: the stripes, the panel, then what the page is. A `fixed` page has every part at its place; a flowing page grows with its words. -->
{#snippet page(label: string, flow: boolean, framed: boolean, body: Snippet)}
  <section class="page" aria-label={label}>
    <div class="ground" aria-hidden="true">{#each STRIPES as stripe, index (stripe)}<span style:background="var(--sheet-{stripe})" style:clip-path={stripePolygon(index)}></span>{/each}</div>
    <div class="panel" aria-hidden="true"></div>
    {#if framed}<div class="frame" aria-hidden="true"></div>{/if}
    <div class="body" class:flow>{@render body()}</div>
  </section>
{/snippet}

<div class="sheet">
  <!-- The cover -->
  {#snippet cover()}
    <div class="banner" aria-hidden="true"></div>
    <svg class="clouds" viewBox="0 0 {SHEET_WIDTH} 260" aria-hidden="true">
      {#each CLOUDS as [x, y, r] (x)}<circle cx={x} cy={y} r={r} />{/each}
      <rect x="20" y="214" width="752" height="30" />
    </svg>
    <img class="abs cover-logo" style={at(44, 38, 104)} src={SCHOOL_LOGO_PATH} alt="" />
    <strong class="abs center school" style={at(0, 40, SHEET_WIDTH, undefined, 32)}>{SCHOOL_LETTERHEAD.NAME.toUpperCase()}</strong>
    <span class="abs center on-banner" style={at(0, 88, SHEET_WIDTH, undefined, 15)}>KINDERGARTEN | ELEMENTARY | JUNIOR HIGH</span>
    <b class="abs center on-banner" style={at(0, 122, SHEET_WIDTH, undefined, 22)}>{title} {sheet.semester.position} | {sheet.class.label}{draft ? ` | ${SheetPageText.DRAFT}` : ""}</b>
    <h3 class="abs profile-title" style={at(56, 262, undefined, undefined, 22)}>{SheetPageText.PROFILE.toUpperCase()}</h3>
    <dl class="abs profile" style={at(56, 300, 484, PROFILE_HEIGHTS.reduce((sum, height) => sum + height, 0))}>
      {#each profile as [label, value], index (label)}
        <div style="--h:{PROFILE_HEIGHTS[index]}"><dt>{label}</dt><dd>{value}</dd></div>
      {/each}
    </dl>
    <div class="abs circle" style={at(528, 278, 224, 224, 60)}>
      {#if sheet.formal_photo && photoPath}<img src={appPath(photoPath(sheet.formal_photo, { slot: MidPhotoSlot.FORMAL }))} alt={sheet.student.full_name} />{:else}<span>{nameInitials(sheet.student.full_name)}</span>{/if}
    </div>
    <footer class="abs footer" style={at(20, 548, 752, 44, 9)}>{SCHOOL_LETTERHEAD.ADDRESS_LINES.join(", ")} | {SCHOOL_LETTERHEAD.PHONE} | {SCHOOL_LETTERHEAD.WEBSITE}</footer>
  {/snippet}
  {@render page(SheetPageText.PROFILE, false, false, cover)}

  <!-- Our Philosophy -->
  {#snippet philosophyPage()}
    {@render head(SheetPageText.PHILOSOPHY_TITLE, null)}
    <div class="abs disc" style={at(80, 220, 240, 240, 24)}><span>{SheetPageText.PHILOSOPHY_WORD.toUpperCase()}</span></div>
    {#each philosophy as name, index (name)}
      <div class="abs pill" class:dark={STRIPES[index % STRIPES.length] === "yellow"} style="{at(360, 150 + index * 38, 360, 30, 15)};--stripe:var(--sheet-{STRIPES[index % STRIPES.length]})">{name.toUpperCase()}</div>
    {/each}
    <p class="abs center note" style={at(60, 520, SHEET_WIDTH - 120, undefined, 12)}>{SheetPageText.PHILOSOPHY_NOTE}</p>
  {/snippet}
  {@render page(SheetPageText.PHILOSOPHY_TITLE, false, true, philosophyPage)}

  <!-- Life @ Millennia WS -->
  {#if sheet.main_photo}
    {#snippet life()}
      {@render head(SheetPageText.LIFE, null)}
      {#if photoPath}<img class="abs large" style={at(51, 140, 690, 410)} src={appPath(photoPath(sheet.main_photo!, { slot: MidPhotoSlot.SIGNATURE }))} alt={SheetPageText.LIFE} />{:else}<p class="abs center note" style={at(60, 320, SHEET_WIDTH - 120, undefined, 12)}>{SheetPageText.NO_PHOTO}</p>{/if}
    {/snippet}
    {@render page(SheetPageText.LIFE, false, true, life)}
  {/if}

  <!-- Health -->
  {#snippet healthPage()}
    {@render head("Health", null)}
    <h3 class="abs label" style={at(44, 136, undefined, undefined, 13)}>{SheetPageText.HEALTH_INFO}</h3>
    <p class="abs box" class:empty={health.health_info.trim() === ""} style={at(44, 156, 336, 176, 10.5)}>{health.health_info.trim() === "" ? MidReportText.NOT_WRITTEN : health.health_info}</p>
    <h3 class="abs label" style={at(44, 342, undefined, undefined, 13)}>{SheetPageText.DIET}</h3>
    <p class="abs box" class:empty={health.dietary_habits.trim() === ""} style={at(44, 362, 336, 176, 10.5)}>{health.dietary_habits.trim() === "" ? MidReportText.NOT_WRITTEN : health.dietary_habits}</p>
    {#each healthRows as [name, value, y] (name)}
      <div class="abs row" style={at(396, y, 352, 26, 12)}><dt>{name}</dt><dd>{value}</dd></div>
    {/each}
    <h3 class="abs label" style={at(396, 238, undefined, undefined, 14)}>{SheetPageText.ATTENDANCE}</h3>
    <h3 class="abs label" style={at(396, 352, undefined, undefined, 13)}>{SheetPageText.VACCINATION}</h3>
    {#each tables as table, side (side)}
      <table class="abs vaccines" style={at(396 + side * 174, 372, 156, undefined, 10)}>
        <thead><tr><th scope="col">{SheetPageText.VACCINES}</th><th scope="col">{SheetPageText.YES}</th><th scope="col">{SheetPageText.NO}</th></tr></thead>
        <tbody>
          {#each table as type (type)}
            <tr><th scope="row">{VACCINE_LABEL[type]}</th><td>{#if received(type)}<Check aria-label={SheetPageText.YES} />{/if}</td><td>{#if !received(type)}<Check aria-label={SheetPageText.NO} />{/if}</td></tr>
          {/each}
        </tbody>
      </table>
    {/each}
  {/snippet}
  {@render page("Health", false, true, healthPage)}

  <!-- The activities, each with its gallery -->
  {#each sheet.pillars as group (group.pillar)}
    {#each group.activities as activity (activity.subject.id)}
      {#snippet activityPage()}
        {@render head(group.pillar === null ? "Subjects" : PILLAR_LABEL[group.pillar], activity.subject.name)}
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
      {@render page(`${group.pillar === null ? "Subjects" : PILLAR_LABEL[group.pillar]}: ${activity.subject.name}`, true, true, activityPage)}
      {#if activity.photos.length > 0 && photoPath}
        {#snippet galleryPage()}
          {@render head(SheetPageText.GALLERY, activity.subject.name)}
          <div class="gallery {galleryLayout(activity.photos.length)}">
            {#each activity.photos as photo (photo.id)}<img src={appPath(photoPath(photo, { subjectId: activity.subject.id }))} alt="{activity.subject.name}: {photo.name}" />{/each}
          </div>
        {/snippet}
        {@render page(`${SheetPageText.GALLERY}: ${activity.subject.name}`, true, true, galleryPage)}
      {/if}
    {/each}
  {/each}

  <!-- Excellence: each event of the narrative, then the Gallery of the student in it -->
  {#each sheet.events as event (event.id)}
    {#snippet eventPage()}
      {@render head(MidReportText.EXCELLENCE, event.title)}
      <div class="text">
        <p class:empty={event.text.trim() === ""}>{event.text.trim() === "" ? MidReportText.NOT_WRITTEN : event.text}</p>
      </div>
    {/snippet}
    {@render page(`${MidReportText.EXCELLENCE}: ${event.title}`, true, true, eventPage)}
    {#if event.photos.length > 0 && photoPath}
      {#snippet eventGalleryPage()}
        {@render head(SheetPageText.GALLERY, event.title)}
        <div class="gallery {galleryLayout(event.photos.length)}">
          {#each event.photos as photo (photo.id)}<img src={appPath(photoPath(photo, { eventId: event.id }))} alt="{event.title}: {photo.name}" />{/each}
        </div>
      {/snippet}
      {@render page(`${SheetPageText.GALLERY}: ${event.title}`, true, true, eventGalleryPage)}
    {/if}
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
    <p class="after">Given below is the MTSS Support Plan for {first}</p>
  {/snippet}
  {@render page(SheetPageText.MTSS_BASELINE, true, true, baseline)}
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
    <p class="after"><strong>{SheetPageText.NEXT_CHECK_IN}</strong> : {sheet.mtss.next_check_in ? sheetDate(sheet.mtss.next_check_in) : SheetPageText.NOT_SET}</p>
  {/snippet}
  {@render page(SheetPageText.MTSS_PLAN, true, true, plan)}
</div>

<style lang="scss">
  // Every length of a page is a number of points of the PDF times `--u` (the width of the page over 792), so the page scales as the file does.
  .sheet {
    --u: calc(100cqw / 792);
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    color: var(--color-primary);
    font-family: "Times New Roman", Times, serif;
  }

  .page {
    position: relative;
    container-type: inline-size;
    aspect-ratio: 792 / 612;
    overflow: hidden;
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    background: var(--sheet-panel);
  }

  .ground {
    position: absolute;
    inset: 0;

    span {
      position: absolute;
      inset: 0;
    }
  }

  .panel {
    position: absolute;
    inset: calc(var(--u) * 20);
    border: 1.5px solid var(--sheet-panel-line);
    border-radius: calc(var(--u) * 16);
    background: var(--sheet-panel);
  }

  .frame {
    position: absolute;
    top: calc(var(--u) * 128);
    right: calc(var(--u) * 32);
    bottom: calc(var(--u) * 32);
    left: calc(var(--u) * 32);
    border: calc(var(--u) * 3) solid var(--color-primary);
    border-radius: calc(var(--u) * 4);
    background: color-mix(in srgb, var(--color-surface) 86%, transparent);
  }

  // A fixed page lays its parts on the page; a flowing page lays them one after another inside the frame and grows with them.
  .body {
    position: absolute;
    inset: 0;
    font-size: calc(var(--u) * 11);
    line-height: 1.2;

    &.flow {
      position: relative;
      box-sizing: border-box;
      min-height: calc(var(--u) * 612);
      padding: calc(var(--u) * 140) calc(var(--u) * 52) calc(var(--u) * 52);
    }
  }

  .abs {
    position: absolute;
    box-sizing: border-box;
    left: calc(var(--u) * var(--x));
    top: calc(var(--u) * var(--y));
    width: calc(var(--u) * var(--w));
    height: calc(var(--u) * var(--h));
    margin: 0;
    font-size: calc(var(--u) * var(--fs, 11));
  }

  .center {
    text-align: center;
  }

  .head {
    position: absolute;
    top: calc(var(--u) * 20);
    right: calc(var(--u) * 20);
    left: calc(var(--u) * 20);
    height: calc(var(--u) * 100);
    border-radius: calc(var(--u) * 16) calc(var(--u) * 16) 0 0;
    background: var(--sheet-head);
    text-align: center;

    h2,
    p {
      margin: 0;
      font-weight: 700;
    }

    h2 {
      padding-top: calc(var(--u) * 30);
      font-size: calc(var(--u) * 32);
      line-height: 1.1;
      text-shadow: calc(var(--u) * 2) calc(var(--u) * 2) 0 var(--sheet-shadow);
    }

    p {
      margin-top: calc(var(--u) * 4);
      font-size: calc(var(--u) * 20);
    }

    &.sub h2 {
      padding-top: calc(var(--u) * 13);
    }

    img {
      position: absolute;
      top: calc(var(--u) * 14);
      right: calc(var(--u) * 18);
      width: calc(var(--u) * 54);
      height: auto;
    }
  }

  .empty {
    color: var(--sheet-note);
    font-style: italic;
  }

  .note {
    color: var(--color-primary);
  }

  // The cover
  .banner {
    position: absolute;
    top: calc(var(--u) * 20);
    right: calc(var(--u) * 20);
    left: calc(var(--u) * 20);
    height: calc(var(--u) * 190);
    border-radius: calc(var(--u) * 16);
    background: var(--color-primary);
  }

  .clouds {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: calc(var(--u) * 260);
    fill: var(--sheet-panel);
  }

  .cover-logo {
    height: auto;
  }

  .school,
  .on-banner {
    color: var(--color-surface);
  }

  .school {
    line-height: 1.1;
  }

  .profile-title {
    text-decoration: underline;
    line-height: 1.1;
  }

  .profile {
    display: flex;
    flex-direction: column;

    div {
      display: flex;
      align-items: flex-start;
      height: calc(var(--u) * var(--h));
      font-size: calc(var(--u) * 13);
    }

    dt {
      box-sizing: border-box;
      flex: none;
      align-self: stretch;
      width: calc(var(--u) * 130);
      padding: calc(var(--u) * 9) calc(var(--u) * 8) 0;
      background: var(--sheet-profile);
      color: var(--color-surface);
      font-size: calc(var(--u) * 11);
    }

    dd {
      flex: 1;
      margin: 0;
      padding: calc(var(--u) * 7) 0 0 calc(var(--u) * 14);
      font-weight: 700;
    }
  }

  .circle {
    display: grid;
    place-items: center;
    overflow: hidden;
    border: calc(var(--u) * 7) solid var(--sheet-gold);
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--sheet-head);
    font-weight: 700;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .footer {
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 0 0 calc(var(--u) * 16) calc(var(--u) * 16);
    background: var(--sheet-orange);
    color: var(--color-surface);
  }

  // Our Philosophy
  .disc {
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--color-primary);
    box-shadow: inset 0 0 0 calc(var(--u) * 20) color-mix(in srgb, var(--color-surface) 12%, transparent);
    color: var(--color-surface);
    font-weight: 700;
  }

  .pill {
    display: grid;
    place-items: center;
    border-radius: calc(var(--u) * 15);
    background: color-mix(in srgb, var(--stripe) 90%, transparent);
    color: var(--color-surface);
    font-weight: 700;

    &.dark {
      color: var(--color-primary);
    }
  }

  // Life
  .large {
    object-fit: contain;
  }

  // Health
  .label {
    color: var(--color-primary);
    font-weight: 700;
    line-height: 1.1;
  }

  .box {
    overflow: hidden;
    padding: calc(var(--u) * 7);
    border: calc(var(--u) * 1.2) solid var(--color-primary);
    background: var(--color-surface);
    color: var(--color-text);
    text-align: justify;
  }

  .row {
    display: flex;
    align-items: center;

    dt {
      flex: 1;
      color: var(--color-primary);
      font-weight: 700;
    }

    dd {
      box-sizing: border-box;
      width: calc(var(--u) * 188);
      height: 100%;
      margin: 0;
      padding: calc(var(--u) * 6) calc(var(--u) * 6) 0;
      border: calc(var(--u) * 1.2) solid var(--color-primary);
      background: var(--color-surface);
      color: var(--color-text);
      font-size: calc(var(--u) * 11);
    }
  }

  .vaccines,
  .grid {
    border-collapse: collapse;
    background: var(--color-surface);
    color: var(--color-text);

    th,
    td {
      border: calc(var(--u) * 1.2) solid var(--color-primary);
      text-align: left;
    }
  }

  .vaccines {
    table-layout: fixed;

    th,
    td {
      height: calc(var(--u) * 24);
      padding: 0 calc(var(--u) * 5);
      font-weight: 400;
    }

    thead th {
      font-weight: 700;
    }

    th:not(:first-child),
    td {
      width: calc(var(--u) * 28);
      padding: 0;
      text-align: center;
      vertical-align: middle;
    }

    th:first-child {
      width: calc(var(--u) * 100);
    }

    :global(svg) {
      width: calc(var(--u) * 14);
      height: calc(var(--u) * 14);
      color: var(--color-primary);
      stroke-width: 3;
    }
  }

  .grid {
    width: 100%;

    th,
    td {
      padding: calc(var(--u) * 6) calc(var(--u) * 5);
      font-size: calc(var(--u) * 10);
    }

    thead th {
      background: var(--sheet-salmon);
      color: var(--color-primary);
      text-align: center;
    }
  }

  .scroll {
    overflow-x: auto;
  }

  .after {
    margin: calc(var(--u) * 10) 0 0;
    font-size: calc(var(--u) * 10.5);
  }

  // An activity
  .text {
    margin-top: calc(var(--u) * 6);

    h3 {
      margin: calc(var(--u) * 6) 0 calc(var(--u) * 1);
      font-size: calc(var(--u) * 11);
    }

    p {
      margin: 0 0 calc(var(--u) * 4);
      color: var(--color-text);
      text-align: justify;
    }
  }

  // The gallery
  .gallery {
    display: grid;
    gap: calc(var(--u) * 10);
    height: calc(var(--u) * 380);
    margin-top: calc(var(--u) * 6);

    img {
      width: 100%;
      height: 100%;
      min-height: 0;
      object-fit: cover;
    }

    &.one {
      grid-template-columns: 1fr;

      img {
        object-fit: contain;
      }
    }

    &.two,
    &.three,
    &.four {
      grid-template-columns: 1fr 1fr;
    }

    &.three img:last-child {
      grid-column: 2;
      grid-row: 1 / span 2;
    }
  }

  // A narrow screen: the same stripes, head and frame, and the parts one after another instead of at their places.
  @media (max-width: 40rem) {
    .page {
      aspect-ratio: auto;
      container-type: normal;
    }

    .sheet {
      --u: 0.0625rem;
    }

    .panel,
    .frame {
      inset: var(--space-2);
    }

    .body,
    .body.flow {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      min-height: 0;
      padding: var(--space-4);
      font-size: var(--text-sm);
    }

    .abs {
      position: static;
      width: auto;
      height: auto;
      font-size: var(--text-sm);
    }

    .head {
      position: relative;
      top: auto;
      right: auto;
      left: auto;
      height: auto;
      padding: var(--space-3) var(--space-5);
      border-radius: var(--radius-md);

      h2,
      &.sub h2 {
        padding-top: 0;
        font-size: var(--text-lg);
      }

      p {
        font-size: var(--text-md);
      }

      img {
        display: none;
      }
    }

    .banner {
      position: relative;
      top: auto;
      right: auto;
      left: auto;
      height: auto;
      padding: var(--space-2);
      border-radius: var(--radius-md);
    }

    .clouds,
    .cover-logo,
    .banner {
      display: none;
    }

    .school,
    .on-banner {
      padding: 0 var(--space-3);
      background: var(--color-primary);
      font-size: var(--text-md);
    }

    .profile-title {
      font-size: var(--text-lg);
    }

    .profile div {
      height: auto;
      font-size: var(--text-sm);

      dt {
        width: 8rem;
        padding: var(--space-1) var(--space-2);
        font-size: var(--text-sm);
      }

      dd {
        padding: var(--space-1) var(--space-2);
      }
    }

    .circle {
      align-self: center;
      width: 12rem;
      height: 12rem;
      font-size: var(--text-2xl);
    }

    .disc {
      align-self: center;
      width: 10rem;
      height: 10rem;
    }

    .pill {
      padding: var(--space-2);
      border-radius: var(--radius-md);
    }

    .row dd {
      width: 8rem;
      height: auto;
      padding: var(--space-1) var(--space-2);
      font-size: var(--text-sm);
    }

    .box {
      padding: var(--space-3);
    }

    .vaccines {
      width: 100%;

      th,
      td {
        height: auto;
        padding: var(--space-1) var(--space-2);
      }

      :global(svg) {
        width: 1rem;
        height: 1rem;
      }
    }

    .grid th,
    .grid td {
      padding: var(--space-1) var(--space-2);
      font-size: var(--text-sm);
    }

    .after,
    .text h3,
    .text p {
      font-size: var(--text-sm);
    }

    .gallery {
      height: auto;
      grid-template-columns: 1fr;
      gap: var(--space-2);

      &.two,
      &.three,
      &.four {
        grid-template-columns: 1fr;
      }

      &.three img:last-child {
        grid-column: auto;
        grid-row: auto;
      }

      img {
        height: auto;
      }
    }

    .large {
      width: 100%;
    }
  }
</style>
