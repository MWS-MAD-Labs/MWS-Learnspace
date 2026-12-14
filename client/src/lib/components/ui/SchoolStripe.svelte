<script lang="ts">
  // The band of the seven colours of the school, under its letterhead.
  let { height = "5px" }: { height?: string } = $props();
</script>

<div class="stripe" style:height aria-hidden="true"></div>

<style lang="scss">
  .stripe {
    background: linear-gradient(90deg, var(--sheet-purple) 0 14.28%, var(--sheet-indigo) 0 28.56%, var(--sheet-blue) 0 42.84%, var(--sheet-green) 0 57.12%, var(--sheet-yellow) 0 71.4%, var(--sheet-orange) 0 85.68%, var(--sheet-red) 0);
    print-color-adjust: exact;
  }
</style>
