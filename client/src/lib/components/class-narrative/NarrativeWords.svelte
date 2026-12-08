<script lang="ts">
  import { ChevronDown } from "@lucide/svelte";
  import { Card, Select } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";

  // The words about the student a text may use, written between braces: for the teachers to see what they may write. Closed until it is needed.
  // With `oninsert`, a word is a button that puts it in the text being written.
  let { oninsert, subjects = null }: { oninsert?: (token: string) => void; subjects?: string[] | null } = $props();
  let open = $state(false);
  // The teacher of one subject names the subject, so it is typed here and not left as an example.
  let subject = $state("");
  const subjectWord = $derived(`{subject_teacher:${subject.trim()}}`);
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
      <table>
        <thead><tr><th scope="col">{ClassNarrativeText.TOKEN_COLUMN}</th><th scope="col">{ClassNarrativeText.MEANING_COLUMN}</th></tr></thead>
        <tbody>
          {#each CLASS_TOKEN_GROUPS as group (group.title)}
            <tr class="group"><th scope="rowgroup" colspan="2">{group.title}</th></tr>
            {#each group.tokens as item (item.token)}
              <tr><td>{@render word(item.token)}</td><td>{item.label}</td></tr>
            {/each}
          {/each}
          <tr class="group"><th scope="rowgroup" colspan="2">{ClassNarrativeText.SUBJECT_GROUP}</th></tr>
          <tr>
            <td>
              <span class="subject">
                <code>{"{subject_teacher:"}</code>
                {#if subjects}
                  <Select id="narrative-words-subject" label={ClassNarrativeText.SUBJECT_INPUT} hideLabel placeholder={ClassNarrativeText.SUBJECT_PLACEHOLDER} options={subjects.map((name) => ({ value: name, label: name }))} value={subject} onchange={(value) => (subject = value)} />
                {:else}
                  <input type="text" class="subject-input" aria-label={ClassNarrativeText.SUBJECT_INPUT} placeholder={ClassNarrativeText.SUBJECT_PLACEHOLDER} maxlength={60} bind:value={subject} />
                {/if}
                <code>{"}"}</code>
                {#if oninsert}<button type="button" class="token" disabled={subject.trim() === ""} onclick={() => oninsert(subjectWord)}>{ClassNarrativeText.SUBJECT_INSERT}</button>{/if}
              </span>
            </td>
            <td>{ClassNarrativeText.SUBJECT_TEACHER}</td>
          </tr>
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

  .subject {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }

  .subject-input {
    width: 8rem;
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
    background: var(--color-surface-card);
    color: inherit;
    font: inherit;
  }

  .token:disabled {
    color: var(--color-text-muted);
    cursor: default;
    text-decoration: none;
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
