<script lang="ts">
  import { Button, EmptyState, Panel } from "#lib/components/ui/index.ts";
  import { ClassReportText, MonthlyPageText } from "#lib/constants/class-report.ts";
  import { classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant, PanelHeading } from "#lib/constants/ui.ts";
  import type { NarrativeStatus } from "#lib/constants/class-narrative.ts";
  import type { PeriodKind } from "#lib/constants/class-report.ts";
  import type { MidOverview } from "#lib/validation/mid-report.ts";
  import { periodFormalCell, periodGalleryCell, periodNarrativeCell, periodSignatureCell, periodStudentStatus } from "#lib/utils/class-period-page.ts";
  import { STUDENTS_SHOWN } from "#lib/utils/class-monthly-page.ts";

  let { classId, semesterId, kind, overview, narrativeStatus, events }: { classId: string; semesterId: string; kind: PeriodKind; overview: MidOverview; narrativeStatus: NarrativeStatus | null | undefined; events: readonly { id: string; title: string }[] } = $props();
  let all = $state(false);
  const shown = $derived(all ? overview.students : overview.students.slice(0, STUDENTS_SHOWN));
  const narrative = $derived(periodNarrativeCell(narrativeStatus));
</script>

<Panel title={ClassReportText.OVERVIEW_TITLE} heading={PanelHeading.SECTION} flush>
  {#if overview.students.length === 0}<div class="pad"><EmptyState title={ClassReportText.NO_STUDENTS} /></div>{:else}
    <div class="wrap"><table><caption>{MonthlyPageText.STUDENTS_CAPTION}</caption><thead><tr><th>{MonthlyPageText.NIS}</th><th>{ClassReportText.STUDENT}</th><th>{MonthlyPageText.NARRATIVE}</th><th>Formal Photo</th><th>Signature</th><th>Gallery</th><th>{MonthlyPageText.STATUS}</th></tr></thead>
      <tbody>{#each shown as row (row.id)}
        {@const status = periodStudentStatus(row, narrativeStatus, events)}
        <tr><td>{row.nis ?? "—"}</td><th scope="row"><a href={classMidReportStudentRoute(classId, row.id, semesterId, kind)}>{row.full_name}</a></th><td><span class="cell"><span class="dot {narrative.dot}" aria-hidden="true"></span>{narrative.label}</span></td>
          {#each [periodFormalCell(row.photos.formal), periodSignatureCell(row.photos.signature), periodGalleryCell(row, events)] as cell, cellIndex (cellIndex)}<td><span class="cell"><span class="dot {cell.dot}" aria-hidden="true"></span>{cell.label}</span></td>{/each}
          <td><span class="cell"><span class="dot {status.dot}" aria-hidden="true"></span>{status.label}</span></td></tr>
      {/each}</tbody></table></div>
    {#if overview.students.length > STUDENTS_SHOWN}<div class="foot"><span>{shown.length} {MonthlyPageText.OF} {overview.students.length} {MonthlyPageText.SHOWN}</span><Button label={all ? MonthlyPageText.FEWER_STUDENTS : MonthlyPageText.ALL_STUDENTS} variant={ButtonVariant.LINK} onclick={() => (all = !all)} /></div>{/if}
  {/if}
</Panel>

<style lang="scss">
  .pad { padding: 0 var(--space-5) var(--space-5); } .wrap { overflow-x: auto; } table { width: 100%; border-collapse: collapse; } caption { @include visually-hidden; }
  th, td { height: 2.75rem; padding: 0 var(--space-3); border-bottom: 1px solid var(--color-border-subtle); text-align: left; white-space: nowrap; }
  thead th { height: 2.5rem; background: var(--color-surface-sunken); font-weight: 500; } tbody th { font-weight: 400; }
  .cell { display: inline-flex; align-items: center; gap: var(--space-2); } .dot { width: .375rem; height: .375rem; border-radius: var(--radius-sm); box-sizing: border-box; }
  .done { background: var(--color-success); } .started { background: var(--color-warning); } .missing { background: var(--color-danger); } .empty { border: 1px solid var(--color-border-strong); }
  .foot { display: flex; align-items: center; justify-content: space-between; height: 3rem; padding: 0 var(--space-5); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
</style>
