<script lang="ts">
  import { ListPopover } from "#lib/components/ui/index.ts";
  import { ClassText } from "#lib/constants/copy.ts";

  // The first person of a cell, and how many more there are, which opens the others.
  type Props = { id: string; people: readonly { name: string }[]; dialogLabel: string };
  let { id, people, dialogLabel }: Props = $props();
</script>

{#if people.length > 0}
  {people[0]!.name}
  {#if people.length > 1}
    <span class="more">
      <ListPopover {id} label="+{people.length - 1}" {dialogLabel} groups={[{ items: people.map((person) => ({ label: person.name })) }]} />
    </span>
  {/if}
{:else}
  {ClassText.EMPTY_VALUE}
{/if}

<style lang="scss">
  .more {
    margin-left: var(--space-1);

    :global(.trigger) {
      color: var(--color-text-muted);
      font-weight: 400;
    }
  }
</style>
