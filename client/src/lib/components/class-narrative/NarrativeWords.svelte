<script lang="ts">
  import { ChevronDown } from "@lucide/svelte";
  import NarrativeWordsTable from "./NarrativeWordsTable.svelte";
  import { Card } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";

  // The words about the student a text may use, for the teachers to see what they may write. Closed until it is needed.
  // With `oninsert`, a word is a button that puts it in the text being written.
  let { oninsert, subjects = null }: { oninsert?: (token: string) => void; subjects?: string[] | null } = $props();
  let open = $state(false);
</script>

<Card>
  <section class="words" aria-labelledby="narrative-words">
    <h2 id="narrative-words">
      <button type="button" aria-expanded={open} onclick={() => (open = !open)}>
        <span>{ClassNarrativeText.TOKENS_TITLE}</span>
        <ChevronDown size={16} aria-hidden="true" class={open ? "turned" : ""} />
      </button>
    </h2>
    {#if open}<NarrativeWordsTable {oninsert} {subjects} />{/if}
  </section>
</Card>

<style lang="scss">
  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
</style>
