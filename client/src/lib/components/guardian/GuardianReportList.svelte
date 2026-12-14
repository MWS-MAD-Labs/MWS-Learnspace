<script lang="ts">
  import { ChevronRight } from "@lucide/svelte";
  import { SchoolStripe } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { GuardianReadingText, GuardianText } from "#lib/constants/copy.ts";
  import { SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import { isSemesterKind, splitByAge, type GuardianListItem } from "#lib/utils/guardian.ts";
  import { shortDateLabel, todayIn } from "#lib/utils/school-date.ts";

  let { items, showChild = false }: { items: GuardianListItem[]; showChild?: boolean } = $props();

  const groups = $derived(splitByAge(items, todayIn(SCHOOL_TIME_ZONE)));
  const sections = $derived(
    [
      { id: "guardian-section-latest", title: GuardianText.SECTION_LATEST, items: groups.latest },
      { id: "guardian-section-earlier", title: GuardianText.SECTION_EARLIER, items: groups.earlier },
    ].filter((section) => section.items.length > 0),
  );
  const day = (iso: string) => shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(iso)));
</script>

<!-- Canvas: Family Portal · Reports. Every report a card with the band of the school; the reports of a semester a wider one with the logo. -->
{#each sections as section (section.id)}
  <section class="section" aria-labelledby={section.id}>
    <h2 id={section.id}>{section.title}</h2>
    <ul class="cards">
      {#each section.items as item (item.key)}
        {@const semester = isSemesterKind(item.kind)}
        <li class:wide={semester}>
          <a class="card" class:semester href={item.href}>
            <span class="card-head">
              {#if semester}<img src={SCHOOL_LOGO_PATH} alt="" width="56" height="56" />{/if}
              <span class="kind">
                <span class="title">{item.title}</span>
                <span class="period" title={item.periodTitle}>{item.period}</span>
              </span>
              {#if item.acknowledged_at === null}<span class="new">{GuardianText.NEW}</span>{/if}
            </span>
            <SchoolStripe height={semester ? "6px" : "4px"} />
            <span class="card-foot">
              <span class="muted">{#if showChild}{item.student.full_name} · {/if}{GuardianText.PUBLISHED} {day(item.published_at)}</span>
              {#if item.acknowledged_at}
                <span class="muted">{GuardianReadingText.READ_ON} {day(item.acknowledged_at)}</span>
              {:else}
                <span class="open">{GuardianReadingText.READ_REPORT}<ChevronRight size={16} aria-hidden="true" /></span>
              {/if}
            </span>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/each}

<style lang="scss">
  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;

    @media (max-width: 60rem) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .wide {
    grid-column: span 2;

    @include mobile {
      grid-column: auto;
    }
  }

  .card {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    text-decoration: none;
    @include transition(border-color, box-shadow);
  }

  .card:hover {
    border-color: var(--color-border-strong);
    box-shadow: var(--shadow-sm, var(--shadow-xs));
  }

  .card-head {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-5, var(--space-4));
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .kind {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .title {
    font-size: var(--text-xs);
    font-weight: 600;
    opacity: 0.9;
  }

  .period {
    font-size: var(--text-lg);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  // A report of a semester: the logo of the school, its kind in gold, its period large.
  .semester {
    .card-head {
      gap: var(--space-5, var(--space-4));
      padding: var(--space-6) var(--space-6);

      @include mobile {
        padding: var(--space-5) var(--space-4);
      }
    }

    img {
      flex: none;
      width: 3.5rem;
      height: 3.5rem;
    }

    .title {
      color: var(--sheet-gold);
      font-size: var(--text-sm);
      opacity: 1;
    }

    .period {
      font-size: var(--text-2xl);
      line-height: 1.2;
    }
  }

  .new {
    flex: none;
    align-self: flex-start;
    padding: 0 var(--space-2);
    border-radius: var(--radius-md);
    background: var(--sheet-gold);
    color: var(--color-text);
    font-size: var(--text-xs);
    font-weight: 600;
    line-height: 1.5rem;
  }

  .card-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-5, var(--space-4));
  }

  .open {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    color: var(--color-primary);
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
