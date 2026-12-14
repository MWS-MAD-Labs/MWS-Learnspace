<script lang="ts">
  import type { Snippet } from "svelte";
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import { ReportSheetText } from "#lib/constants/class-report.ts";

  // The head of a report of the school: the maroon band with the logo, the name of the school and what this report is, and the rainbow under it.
  // `side` sets something on the left of the band, as the student on the monthly report on screen; the logo then goes to the right, so the words
  // are in the very middle.
  let { title, side }: { title: string; side?: Snippet } = $props();
</script>

<div class="banner" class:sided={side !== undefined}>
  {#if side}<div class="side">{@render side()}</div>{/if}
  <div class="head">
    {#if !side}<img src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} />{/if}
    <div class="words">
      <strong>{SCHOOL_LETTERHEAD.NAME.toUpperCase()}</strong>
      <span>{ReportSheetText.LEVELS}</span>
      <h1>{title}</h1>
    </div>
  </div>
  {#if side}<img class="logo-right" src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} />{/if}
</div>
<div class="rainbow" aria-hidden="true"></div>

<style lang="scss">
  .banner {
    padding: var(--space-4);
    background: var(--color-primary);
    color: var(--color-surface);
    font-family: var(--font-body);
    text-align: center;
    print-color-adjust: exact;

    &.sided {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: var(--space-4);
      align-items: center;

      @media (max-width: 40rem) {
        grid-template-columns: 1fr;
        justify-items: center;
      }
    }
  }

  // As large as the ring of the student on the left, so the Kop reads the same each side.
  .logo-right {
    justify-self: end;
    width: 5rem;
    height: auto;

    // On a phone the band is one column: the logo on top, the words, then the student.
    @media (max-width: 40rem) {
      order: -1;
      justify-self: center;
      width: 3.5rem;
    }
  }

  .side {
    justify-self: start;

    @media (max-width: 40rem) {
      order: 1;
      justify-self: center;
    }
  }

  .head {
    display: flex;
    gap: var(--space-5);
    align-items: center;
    justify-content: center;

    img {
      width: 4.5rem;
      height: auto;
    }
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: 0.5mm;

    strong {
      font-size: 16pt;
    }

    span {
      font-size: 8pt;
    }

    h1 {
      margin: 0;
      font-size: inherit;
      font-weight: 700;
    }
  }

  .rainbow {
    height: 1.2mm;
    margin-bottom: 4mm;
    background: linear-gradient(90deg, var(--sheet-purple) 0 14.28%, var(--sheet-indigo) 0 28.56%, var(--sheet-blue) 0 42.84%, var(--sheet-green) 0 57.12%, var(--sheet-yellow) 0 71.4%, var(--sheet-orange) 0 85.68%, var(--sheet-red) 0);
    print-color-adjust: exact;
  }
</style>
