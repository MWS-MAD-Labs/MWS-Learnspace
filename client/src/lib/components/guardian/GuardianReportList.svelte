<script lang="ts">
  import { ChevronRight } from "@lucide/svelte";
  import { Badge } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { guardianReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { splitReports } from "#lib/utils/guardian.ts";
  import { reportPeriodLabel, reportPeriodShort, reportTitle } from "#lib/utils/iep-report.ts";
  import { shortDateLabel, todayIn } from "#lib/utils/school-date.ts";
  import type { GuardianReportItem } from "#lib/validation/guardian.ts";

  let { items, showChild = false }: { items: GuardianReportItem[]; showChild?: boolean } = $props();

  const groups = $derived(splitReports(items));
  const sections = $derived(
    [
      { id: "new", title: GuardianText.SECTION_NEW, items: groups.fresh, fresh: true },
      { id: "earlier", title: GuardianText.SECTION_EARLIER, items: groups.earlier, fresh: false },
    ].filter((section) => section.items.length > 0),
  );
  const shared = (item: GuardianReportItem) => `${GuardianText.PUBLISHED} ${shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(item.published_at)))}`;
</script>

{#each sections as section (section.id)}
  <section class="section" aria-labelledby="guardian-section-{section.id}">
    <h2 id="guardian-section-{section.id}">{section.title}</h2>
    <ul class="list">
      {#each section.items as item (item.id)}
        <li>
          <a class="row" class:fresh={section.fresh} href={guardianReportRoute(item.id)}>
            <span class="main">
              <strong class="title">{reportTitle(item.report_type)}</strong>
              <span class="period" title={reportPeriodLabel(item.report_type, item.period_start, item.period_end)}>{reportPeriodShort(item.report_type, item.period_start, item.period_end)}</span>
              <span class="muted">{#if showChild}{item.student.full_name}, {/if}{shared(item)}</span>
            </span>
            <span class="tail">
              <Badge label={section.fresh ? GuardianText.NEW : GuardianText.READ} tone={section.fresh ? BadgeTone.ACCENT : BadgeTone.NEUTRAL} />
              <ChevronRight size={20} aria-hidden="true" />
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
    font-size: var(--text-md);
    font-weight: 700;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-4) var(--space-4) var(--space-5, var(--space-4));
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text-muted);
    text-decoration: none;
    @include transition(border-color, box-shadow);
  }

  .row:hover {
    border-color: var(--color-border-strong);
    box-shadow: var(--shadow-sm, var(--shadow-xs));
  }

  .row.fresh {
    border-left: 4px solid var(--color-secondary);
    color: var(--color-text);
  }

  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .title {
    font-size: var(--text-lg);
    color: var(--color-text);
  }

  .period {
    font-size: var(--text-md);
  }

  .muted {
    font-size: var(--text-sm);
  }

  .tail {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    flex-shrink: 0;
  }
</style>
