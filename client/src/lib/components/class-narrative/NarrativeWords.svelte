<script lang="ts">
  import { ChevronDown } from "@lucide/svelte";
  import { Card } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";
  import { SUBJECT_TEACHER_EXAMPLE } from "#lib/utils/iep-narrative-tokens.ts";

  // The words about the student a text may use, written between braces: for the teachers to see what they may write. Closed until it is needed.
  // With `oninsert`, a word is a button that puts it in the text being written.
  let { oninsert }: { oninsert?: (token: string) => void } = $props();
  let open = $state(false);
</script>

{#snippet word(token: string)}
  {#if oninsert}
    <button type="button" class="token" onclick={() => oninsert(token)}><code>{token}</code></button>
  {:else}
    <code>{token}</code>
  {/if}
{/snippet}

<Card>
  <section class="words" aria-labelledby="narrative-words">
    <h2 id="narrative-words">
      <button type="button" aria-expanded={open} onclick={() => (open = !open)}>
        <span>{ClassNarrativeText.TOKENS_TITLE}</span>
        <ChevronDown size={16} aria-hidden="true" class={open ? "turned" : ""} />
      </button>
    </h2>
    {#if open}
      <p class="muted">{ClassNarrativeText.TOKENS_NOTE}</p>
      <table>
        <thead><tr><th scope="col">{ClassNarrativeText.TOKEN_COLUMN}</th><th scope="col">{ClassNarrativeText.MEANING_COLUMN}</th></tr></thead>
        <tbody>
          {#each CLASS_TOKEN_GROUPS as group (group.title)}
            <tr class="group"><th scope="rowgroup" colspan="2">{group.title}</th></tr>
            {#each group.tokens as item (item.token)}
              <tr><td>{@render word(item.token)}</td><td>{item.label}</td></tr>
            {/each}
          {/each}
          <tr><td>{@render word(SUBJECT_TEACHER_EXAMPLE)}</td><td>{ClassNarrativeText.SUBJECT_TEACHER}</td></tr>
        </tbody>
      </table>
    {/if}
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

  .token {
    padding: 0;
    color: var(--color-primary);
    text-decoration: underline;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);
  }

  th,
  td {
    padding: var(--space-2);
    border-bottom: 1px solid var(--color-border);
    text-align: left;
  }

  .group th {
    color: var(--color-primary);
  }
</style>
