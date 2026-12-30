<script lang="ts">
  // Names and what is said of each, in the frame of the tables of Services. A name written before it was asked for may be empty.
  type Props = { legend: string; column: string; textColumn: string; rows: { name: string; text: string }[] };

  let { legend, column, textColumn, rows }: Props = $props();
</script>

<table class="areas" aria-label={legend}>
  <thead>
    <tr><th scope="col" class="name">{column}</th><th scope="col">{textColumn}</th></tr>
  </thead>
  <tbody>
    {#each rows as row, index (index)}
      <tr><th scope="row" class="name">{row.name}</th><td>{row.text}</td></tr>
    {/each}
  </tbody>
</table>

<style lang="scss">
  .areas {
    width: 100%;
    border: 1px solid var(--color-border-subtle);
    border-collapse: separate;
    border-spacing: 0;
    border-radius: var(--radius-md);
    overflow: clip;
    font-size: var(--text-sm);
    table-layout: fixed;
  }

  th,
  td {
    padding: var(--space-2) var(--space-4);
    text-align: left;
    vertical-align: top;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  thead th {
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
    font-weight: 500;
  }

  tbody th,
  tbody td {
    border-top: 1px solid var(--color-border-subtle);
  }

  tbody th {
    font-weight: 500;
  }

  td {
    white-space: pre-line;
  }

  .name {
    width: 28%;
  }

  // On a phone the name is over what is said of it.
  @media (max-width: 40rem) {
    .areas,
    tbody,
    tr,
    th,
    td {
      display: block;
      box-sizing: border-box;
    }

    .areas,
    .name {
      width: auto;
    }

    thead {
      @include visually-hidden;
    }

    tbody tr + tr {
      border-top: 1px solid var(--color-border-subtle);
    }

    tbody th {
      padding-bottom: 0;
      border-top: 0;
      font-weight: 600;

      &:empty {
        display: none;
      }
    }

    tbody td {
      border-top: 0;
    }
  }
</style>
