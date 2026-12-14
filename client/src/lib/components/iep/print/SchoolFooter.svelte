<script lang="ts">
  import { SCHOOL_LETTERHEAD } from "#lib/constants/school.ts";

  // The foot of a sheet: the school and its site on the left, and what the sheet is said to be on the right.
  let { note }: { note?: string } = $props();
</script>

<footer class="footer">
  <span>{SCHOOL_LETTERHEAD.NAME} | {SCHOOL_LETTERHEAD.WEBSITE}</span>
  {#if note}<span>{note}</span>{/if}
</footer>

<style lang="scss">
  .footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2mm 6mm;
    margin-top: 6mm;
    padding-top: 2mm;
    border-top: 0.3mm solid var(--color-text-muted);
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: 8pt;
  }
</style>
