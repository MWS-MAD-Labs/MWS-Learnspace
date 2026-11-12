<script lang="ts">
  import { ShellText } from "#lib/constants/copy.ts";
</script>

<!-- A red dot: something here waits for the person. -->
<span class="dot" role="img" aria-label={ShellText.NEEDS_ATTENTION}></span>

<style lang="scss">
  .dot {
    display: inline-block;
    flex: none;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--color-danger-strong);
  }
</style>
