<script lang="ts">
  import { Avatar } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { initialsOf } from "#lib/utils/guardian.ts";

  type Child = { id: string; name: string };
  // fresh: how many reports are not read yet, by child, and "" for all of them.
  type Props = { children: readonly Child[]; selected: string; fresh?: Record<string, number>; onselect: (studentId: string) => void };

  let { children, selected, fresh = {}, onselect }: Props = $props();
</script>

<!-- One child is only named. With more, each child is a card to choose, and one more for all of them. -->
{#if children.length === 1}
  <div class="single">
    <Avatar text={initialsOf(children[0]!.name)} />
    <strong>{children[0]!.name}</strong>
  </div>
{:else}
  <div class="choices" role="radiogroup" aria-label={GuardianText.CHILD}>
    <button type="button" class="choice" class:on={selected === ""} role="radio" aria-checked={selected === ""} onclick={() => onselect("")}>
      <Avatar text={String(children.length)} />
      <span class="name">{GuardianText.ALL_CHILDREN}</span>
      {#if (fresh[""] ?? 0) > 0}<span class="fresh">{fresh[""]} {GuardianText.NEW}</span>{/if}
    </button>
    {#each children as child (child.id)}
      <button type="button" class="choice" class:on={selected === child.id} role="radio" aria-checked={selected === child.id} onclick={() => onselect(child.id)}>
        <Avatar text={initialsOf(child.name)} />
        <span class="name">{child.name}</span>
        {#if (fresh[child.id] ?? 0) > 0}<span class="fresh">{fresh[child.id]} {GuardianText.NEW}</span>{/if}
      </button>
    {/each}
  </div>
{/if}

<style lang="scss">
  .single,
  .choice {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-4) var(--space-2) var(--space-2);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    font: inherit;
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .choice {
    cursor: pointer;
    @include transition(border-color, background-color);
  }

  .choice:hover {
    border-color: var(--color-border-strong);
  }

  .choice.on {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
  }

  .name {
    flex: 1;
    font-weight: 600;
    text-align: left;
  }

  .fresh {
    padding: 0 var(--space-2);
    border-radius: var(--radius-md);
    background: var(--color-primary);
    color: var(--color-text-inverse);
    font-size: var(--text-xs);
    font-weight: 600;
    line-height: 1.5rem;
    white-space: nowrap;
  }

  .choice {
    flex: 1 1 13rem;
    max-width: 18rem;
    padding: var(--space-3) var(--space-4) var(--space-3) var(--space-3);
  }
</style>
