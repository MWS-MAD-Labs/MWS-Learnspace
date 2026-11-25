<script lang="ts">
  import { IepPrintText } from "#lib/constants/copy.ts";
  import type { AdaptationRow } from "#lib/utils/iep-program-print.ts";
  import { IepAdaptationLabel } from "#lib/constants/copy.ts";

  // The services table of the paper: a row for each choice with its mark in the column of Modification, Accommodation or Option.
  let { column, rows }: { column: string; rows: AdaptationRow[] } = $props();
</script>

<table>
  <thead>
    <tr>
      <th scope="col">{column}</th>
      <th scope="col" class="mark">{IepAdaptationLabel.MODIFICATION}</th>
      <th scope="col" class="mark">{IepAdaptationLabel.ACCOMMODATION}</th>
      <th scope="col" class="mark">{IepAdaptationLabel.OPTION}</th>
    </tr>
  </thead>
  <tbody>
    {#each rows as row (row.name)}
      <tr>
        <th scope="row">{row.name}</th>
        <td class="mark">{row.modification ? IepPrintText.MARK : ""}</td>
        <td class="mark">{row.accommodation ? IepPrintText.MARK : ""}</td>
        <td class="mark">{row.option ? IepPrintText.MARK : ""}</td>
      </tr>
    {/each}
  </tbody>
</table>

<style lang="scss">
  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 1.5mm 2mm;
    border: 0.3mm solid var(--color-text-muted);
    text-align: left;
    font-weight: 400;
  }

  thead th {
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-weight: 700;
  }

  tbody th {
    font-weight: 400;
  }

  .mark {
    width: 24mm;
    text-align: center;
  }

  tr {
    break-inside: avoid;
  }
</style>
