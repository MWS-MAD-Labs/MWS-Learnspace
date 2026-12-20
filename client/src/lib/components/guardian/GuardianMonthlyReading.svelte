<script lang="ts">
  import { Check, Download } from "@lucide/svelte";
  import { followSections } from "#lib/actions/scroll-spy.ts";
  import ReportBanner from "#lib/components/class-report/ReportBanner.svelte";
  import { Button } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { ReportSheetText } from "#lib/constants/class-report.ts";
  import { GuardianPrintText, GuardianReadingText, GuardianText } from "#lib/constants/copy.ts";
  import { GuardianReadingSection } from "#lib/constants/guardian.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { downloadFromUrl } from "#lib/utils/download.ts";
  import { appPath } from "#lib/utils/app-path.ts";
  import { monthlyReading, readingSections, sectionOfHash } from "#lib/utils/guardian-monthly.ts";
  import { nameInitials } from "#lib/utils/mid-sheet.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import type { ReportSheet } from "#lib/validation/class-report.ts";

  // The monthly report as a family reads it on a screen (canvas: Family Portal · Monthly Report). The same page for the family and for the staff
  // who look before it goes: `preview` says so on top and has nothing to mark as read. The sheet and the PDF keep the paper version.
  type Props = {
    sheet: ReportSheet;
    pdfPath: string;
    photoPath?: (photoId: string) => string;
    preview?: boolean;
    replaced?: boolean;
    acknowledgedAt?: string | null;
    saving?: boolean;
    onmark?: () => void;
  };

  let { sheet, pdfPath, photoPath, preview = false, replaced = false, acknowledgedAt = null, saving = false, onmark }: Props = $props();

  const reading = $derived(monthlyReading(sheet));
  const sections = $derived(readingSections(reading, photoPath !== undefined));
  const canMark = $derived(!preview && !replaced && acknowledgedAt === null);
  const readOn = $derived(acknowledgedAt ? `${GuardianText.READ_ON} ${formatSchoolDateTime(acknowledgedAt, SCHOOL_TIME_ZONE)}` : "");
  const heading = $derived(`${ReportSheetText.TITLE} | ${sheet.class.name} | ${monthLabel(sheet.month)}`);
  const levelLabel = (label: string) => label.replace(/^\d+\s+/, "");
  const subjectLevel = (subject: (typeof reading.scales)[number]["subjects"][number]) => {
    const levels = subject.objectives.map((objective) => objective.level).filter((level): level is NonNullable<typeof level> => level !== null);
    const first = levels[0];
    return first && levels.every((level) => level.label === first.label) ? { label: levelLabel(first.label), tone: first.tone } : { label: "Mixed levels", tone: "mixed" };
  };

  // The tab of the part being read: the one a link names first, then the one the window is at.
  let active = $state<GuardianReadingSection | null>(null);
  $effect(() => {
    const ids = sections.map((section) => section.id);
    active = sectionOfHash(window.location.hash, sections) ?? ids[0] ?? null;
    return followSections(ids, (id) => (active = id));
  });
</script>

<article class="reading">
  {#if preview}<p class="preview" role="status">{GuardianReadingText.PREVIEW}</p>{/if}

  <div class="toolbar">
    <Button label={GuardianPrintText.DOWNLOAD_PDF} icon={Download} variant={ButtonVariant.OUTLINE} onclick={() => downloadFromUrl(pdfPath)} />
  </div>

  {#snippet who()}
    <div class="who">
      <span class="circle" aria-hidden="true">{nameInitials(sheet.student.full_name)}</span>
      <h2 class="name">{sheet.student.full_name}</h2>
    </div>
  {/snippet}
  <header class="kop"><ReportBanner title={heading} side={who} /></header>

  {#if replaced}<p class="warning" role="status">{GuardianText.REPLACED}</p>{/if}

  <div class="body">
    {#if sections.length > 1}
      <nav class="sections" aria-label={GuardianReadingText.IN_REPORT}>
        <span class="nav-title">{GuardianReadingText.IN_REPORT}</span>
        {#each sections as section (section.id)}
          <a href="#{section.id}" class:active={active === section.id} aria-current={active === section.id ? "location" : undefined} onclick={() => (active = section.id)}>{section.label}</a>
        {/each}
      </nav>
    {/if}

    <div class="parts">
      {#each reading.points as point (point.id)}
        <section id={point.id} aria-labelledby="{point.id}-title">
          <h2 id="{point.id}-title">{point.title}</h2>
          {#each point.paragraphs as paragraph, index (index)}<p class="text">{paragraph}</p>{/each}
        </section>
      {/each}

      {#if reading.scales.length > 0}
        <section id={GuardianReadingSection.OBJECTIVES} aria-labelledby="{GuardianReadingSection.OBJECTIVES}-title">
          <h2 id="{GuardianReadingSection.OBJECTIVES}-title">{GuardianReadingText.OBJECTIVES}</h2>
          {#each reading.scales as scale, index (index)}
            <ul class="legend" aria-label={GuardianReadingText.OBJECTIVES}>
              {#each scale.levels as level (level.label)}<li class="chip {level.tone}">{level.label}</li>{/each}
            </ul>
            {#each scale.subjects as subject (subject.name)}
              {@const level = subjectLevel(subject)}
              <div class="subject {level.tone}">
                <div class="subject-head">
                  <h3>{subject.name}</h3>
                </div>
                <ol>
                  {#each subject.objectives as objective (objective.id)}
                    <li>
                      <span class="objective">{objective.text}</span>
                      {#if objective.level}<span class="objective-level {objective.level.tone}" title={objective.level.label}>{levelLabel(objective.level.label)}</span>{/if}
                    </li>
                  {/each}
                </ol>
              </div>
            {/each}
          {/each}
        </section>
      {/if}

      {#if photoPath && reading.photos.length > 0}
        <section id={GuardianReadingSection.PHOTOS} aria-labelledby="{GuardianReadingSection.PHOTOS}-title">
          <h2 id="{GuardianReadingSection.PHOTOS}-title">{GuardianReadingText.PHOTOS}</h2>
          <ul class="photos">
            {#each reading.photos as photo (photo.id)}
              <li class:main={photo.is_main}><img src={appPath(photoPath(photo.id))} alt={photo.name} loading="lazy" /></li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if canMark}
        <section class="finished" aria-label={GuardianReadingText.FINISHED}>
          <div>
            <strong>{GuardianReadingText.FINISHED}</strong>
            <p>{GuardianReadingText.FINISHED_HINT}</p>
          </div>
          <Button label={GuardianText.MARK_AS_READ} icon={Check} loading={saving} onclick={onmark} />
        </section>
      {:else if readOn}
        <p class="finished read" role="status"><Check size={18} aria-hidden="true" />{readOn}</p>
      {/if}
    </div>
  </div>
</article>

<style lang="scss">
  .reading {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    width: 100%;
    max-width: 72rem;
    margin-inline: auto;
  }

  .preview,
  .warning {
    margin: 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }











  .toolbar {
    display: flex;
    justify-content: flex-end;

    @include mobile {
      :global(button) {
        width: 100%;
      }
    }
  }

  .kop {
    width: 100%;
    overflow: hidden;
    border-radius: var(--radius-md);
  }

  .who {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    max-width: 10rem;
  }

  .circle {
    display: grid;
    place-items: center;
    width: 5rem;
    height: 5rem;
    border: 3px solid var(--sheet-gold);
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--sheet-head, var(--color-primary));
    font-size: var(--text-xl);
    font-weight: 700;
  }

  // Gold as the ring, so the name reads apart from the white of the Kop.
  .name {
    margin: 0;
    color: var(--sheet-gold);
    font-size: var(--text-base);
    text-align: center;
    overflow-wrap: anywhere;
  }

  .body {
    display: flex;
    width: 100%;
    gap: var(--space-8, var(--space-6));
    align-items: flex-start;

    @include mobile {
      flex-direction: column;
      gap: var(--space-4);
    }
  }

  .sections {
    position: sticky;
    top: var(--space-4);
    display: flex;
    flex-direction: column;
    flex: 0 0 13rem;
    gap: 2px;

    a {
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md);
      color: var(--color-text);
      text-decoration: none;
    }

    a:hover {
      background: var(--color-surface-sunken);
    }

    a.active {
      background: var(--color-primary-soft);
      color: var(--color-primary);
      font-weight: 600;
    }

    @include mobile {
      position: static;
      flex-direction: row;
      flex: none;
      width: 100%;
      gap: var(--space-2);
      overflow-x: auto;

      a {
        flex: none;
        border: 1px solid var(--color-border-subtle);
        background: var(--color-surface-card);
        white-space: nowrap;
      }
    }
  }

  .nav-title {
    padding: 0 var(--space-3) var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;

    @include mobile {
      display: none;
    }
  }

  .parts {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-8, var(--space-6));
    min-width: 0;
    max-width: none;

    > section {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      scroll-margin-top: var(--space-4);
    }
  }

  // The title of each part in the colour of the school, so the parts read apart.
  .parts h2 {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-xl);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  p {
    margin: 0;
    line-height: 1.65;
  }

  .text {
    font-size: var(--text-md);
    line-height: 1.7;
  }






  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chip {
    display: inline-flex;
    flex: none;
    align-items: center;
    height: 1.5rem;
    padding: 0 var(--space-2);
    border-radius: var(--radius-md);
    font-size: var(--text-xs);
    font-weight: 600;
    white-space: nowrap;

    &.first,
    &.none {
      background: var(--color-surface-sunken);
      color: var(--color-text-muted);
    }

    &.second {
      background: var(--color-info-soft);
      color: var(--color-info);
    }

    &.third {
      background: var(--color-success-soft);
      color: var(--color-success);
    }
  }

  .subject {
    overflow: hidden;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    &.first { background: var(--color-surface-sunken); }
    &.second { background: var(--color-info-soft); }
    &.third { background: var(--color-success-soft); }
    &.mixed { background: var(--color-surface-card); }

    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: flex-start;
      gap: var(--space-4);
      padding: var(--space-3) var(--space-5, var(--space-4));

      @include mobile {
        flex-wrap: wrap;
        gap: var(--space-2) var(--space-3);
      }
    }

    li + li {
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  .subject-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-5, var(--space-4));
    border-bottom: 1px solid var(--color-border-subtle);
    background: var(--color-surface-sunken);
  }

  .objective {
    flex: 1;
    min-width: 0;
    line-height: 1.6;
  }

  .objective-level {
    flex: none;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;

    &.second { color: var(--color-info); }
    &.third { color: var(--color-success); }
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .photos {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;

    li.main {
      grid-column: span 2;
      grid-row: span 2;
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: var(--radius-md);
    }

    @include mobile {
      grid-template-columns: 1fr 1fr;

      li.main {
        grid-column: span 2;
        grid-row: auto;
      }
    }
  }

  .parts > section.finished {
    display: flex;
    flex-wrap: nowrap;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    gap: var(--space-4);
    padding: var(--space-5) var(--space-6);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    > div {
      min-width: 0;
      text-align: left;
    }

    :global(button) {
      margin-left: auto;
    }

    p {
      color: var(--color-text-muted);
    }

    &.read {
      justify-content: flex-start;
      gap: var(--space-2);
      color: var(--color-success);
      font-size: var(--text-sm);
    }
  }
</style>
