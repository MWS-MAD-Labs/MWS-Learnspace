<script lang="ts">
  import { Badge, EmptyState, ListPopover, Panel } from "#lib/components/ui/index.ts";
  import { ClassReportText, MonthlyPageText } from "#lib/constants/class-report.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import type { SubjectRow } from "#lib/utils/class-monthly-page.ts";

  // The subjects of the month, one to a row: the way to where it is written, who writes it, how many students are done, and where it stands.
  let { rows }: { rows: readonly SubjectRow[] } = $props();
</script>

<Panel title={ClassReportText.SUBJECTS} heading={PanelHeading.SECTION} flush>
  {#if rows.length === 0}
    <div class="pad"><EmptyState title={ClassReportText.NO_SUBJECTS} /></div>
  {:else}
    <div class="wrap">
      <table>
        <caption>{MonthlyPageText.SUBJECTS_CAPTION}</caption>
        <thead>
          <tr>
            <th scope="col">{MonthlyPageText.SUBJECT}</th>
            <th scope="col">{MonthlyPageText.TEACHER}</th>
            <th scope="col" class="end">{MonthlyPageText.DONE_COLUMN}</th>
            <th scope="col">{MonthlyPageText.STATUS}</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.id)}
            <tr>
              <td><a href={row.href}>{row.name}</a></td>
              <td>
                {row.teachers[0] ?? "-"}
                {#if row.teachers.length > 1}
                  <span class="more"><ListPopover id="subject-teachers-{row.id}" label="+{row.teachers.length - 1}" dialogLabel="{MonthlyPageText.TEACHERS_OF} {row.name}" groups={[{ items: row.teachers.map((name) => ({ label: name })) }]} /></span>
                {/if}
              </td>
              <td class="end">{row.done}</td>
              <td><Badge label={row.status.label} tone={row.status.tone} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</Panel>

<style lang="scss">
  .pad {
    padding: 0 var(--space-5) var(--space-5);
  }

  .wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  caption {
    @include visually-hidden;
  }

  th,
  td {
    height: 2.75rem;
    padding: 0 var(--space-3);
    border-bottom: 1px solid var(--color-border-subtle);
    text-align: left;
    white-space: nowrap;
  }

  tr:last-child td {
    border-bottom: 0;
  }

  thead th {
    height: 2.5rem;
    background: var(--color-surface-sunken);
    font-weight: 500;
  }

  .end {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .more {
    margin-left: var(--space-1);
    color: var(--color-text-muted);
  }
</style>
