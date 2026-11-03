<script lang="ts">
  import { SpinnerSize } from "#lib/constants/ui.ts";

  let { size = SpinnerSize.MD }: { size?: SpinnerSize } = $props();
</script>

<span class="spinner {size}" aria-hidden="true"></span>

<style lang="scss">
  .spinner {
    display: inline-block;
    border: 2px solid currentColor;
    border-right-color: transparent;
    border-radius: var(--radius-full);
    animation: spin 0.7s linear infinite;

    @media (prefers-reduced-motion: reduce) {
      animation-duration: 1.6s;
    }
  }

  .sm {
    width: 0.875rem;
    height: 0.875rem;
  }

  .md {
    width: 1.125rem;
    height: 1.125rem;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
