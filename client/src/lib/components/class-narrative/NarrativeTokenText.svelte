<script lang="ts">
  import { paragraphsOf, tokenPieces } from "#lib/utils/class-narrative-sections.ts";

  // A text of the narrative as it stands, in paragraphs, the words that change for each student marked with what they become.
  let { text }: { text: string } = $props();
</script>

<div class="document">
  {#each paragraphsOf(text) as paragraph, index (index)}
    <p>{#each tokenPieces(paragraph) as piece, at (at)}{#if piece.token}<span class="token" title={piece.token}>{piece.text}</span>{:else}{piece.text}{/if}{/each}</p>
  {/each}
</div>

<style lang="scss">
  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    max-width: 42.5rem;
    font-size: var(--text-sm);
    line-height: 1.7;

    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
  }

  .token {
    display: inline-block;
    padding: 0 var(--space-1);
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-accent);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    line-height: 1.4;
  }
</style>
