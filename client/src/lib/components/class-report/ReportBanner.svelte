<script lang="ts">
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import { ReportSheetText } from "#lib/constants/class-report.ts";

  // The head of a report of the school: the maroon band with the logo, the name of the school and what this report is, and the rainbow under it.
  let { title }: { title: string } = $props();
</script>

<div class="banner">
  <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} />
  <div>
    <strong>{SCHOOL_LETTERHEAD.NAME.toUpperCase()}</strong>
    <span>{ReportSheetText.LEVELS}</span>
    <h1>{title}</h1>
  </div>
</div>
<div class="rainbow" aria-hidden="true"></div>

<style lang="scss">
  .banner {
    display: flex;
    gap: var(--space-5);
    align-items: center;
    justify-content: center;
    padding: var(--space-4);
    background: var(--color-primary);
    color: var(--color-surface);
    font-family: var(--font-body);
    text-align: center;
    print-color-adjust: exact;

    img {
      width: 4.5rem;
      height: auto;
    }

    div {
      display: flex;
      flex-direction: column;
      gap: 0.5mm;
    }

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
