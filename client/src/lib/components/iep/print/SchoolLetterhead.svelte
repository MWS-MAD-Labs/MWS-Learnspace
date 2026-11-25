<script lang="ts">
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";

  // The letterhead of the school on its sheets: the mark on the left, the name with where it is and how to reach it in the middle, and the same
  // room on the right so the name is truly in the middle, under a line of the colour of the school.
</script>

<header class="letterhead">
  <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} />
  <address>
    <strong>{SCHOOL_LETTERHEAD.NAME.toUpperCase()}</strong>
    {#each SCHOOL_LETTERHEAD.ADDRESS_LINES as line (line)}<span>{line}</span>{/each}
    <span>{SCHOOL_LETTERHEAD.PHONE} | {SCHOOL_LETTERHEAD.WEBSITE} | {SCHOOL_LETTERHEAD.EMAIL}</span>
  </address>
  <span class="balance" aria-hidden="true"></span>
</header>

<style lang="scss">
  .letterhead {
    display: grid;
    grid-template-columns: 22mm 1fr 22mm;
    align-items: center;
    gap: 4mm;
    margin-bottom: 5mm;
    padding-bottom: 3mm;
    border-bottom: 0.8mm solid var(--color-primary);
    font-family: var(--font-body);

    img {
      display: block;
      width: 22mm;
      height: auto;
    }
  }

  address {
    display: flex;
    flex-direction: column;
    align-items: center;
    font-size: 8.5pt;
    font-style: normal;
    line-height: 1.4;
    text-align: center;
  }

  strong {
    margin-bottom: 0.5mm;
    color: var(--color-primary);
    font-size: 14pt;
    line-height: 1.2;
  }
</style>
