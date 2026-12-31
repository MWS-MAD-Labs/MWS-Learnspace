<script lang="ts">
  import { Badge, ListPopover } from "#lib/components/ui/index.ts";
  import type { ReviewBlock } from "#lib/constants/class-narrative.ts";
  import { ReportTrackerText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { BLOCK_TIP, cellValue, trailItems, type TrackerCell } from "#lib/utils/report-tracker.ts";

  // One value of a report in a tracker, of the classes or of the IEP. `parts` is what the report is written in; `failure` is why it was not approved just now.
  type Props = { id: string; name: string; column: string; report: TrackerCell; deadline: string | null; parts?: ReportTrackerText; tips?: Record<ReviewBlock, string>; failure?: string };
  let { id, name, column, report, deadline, parts = ReportTrackerText.SECTIONS, tips = BLOCK_TIP, failure }: Props = $props();
  const value = $derived(failure ? { badge: ReportTrackerText.NOT_APPROVED, tone: BadgeTone.DANGER, title: failure } : cellValue(report, column, parts, tips));
</script>

{#if !value}
  {ClassText.EMPTY_VALUE}
{:else if "rounds" in value}
  <ListPopover {id} label={value.rounds} dialogLabel="{ReportTrackerText.REVIEW} · {name}" groups={[{ items: trailItems(report, deadline) }]} />
{:else if "badge" in value}
  <span title={value.title}><Badge label={value.badge} tone={value.tone} /></span>
{:else}
  <span title={value.title}>{value.text}</span>
{/if}
