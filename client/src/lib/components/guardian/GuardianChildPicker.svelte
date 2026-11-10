<script lang="ts">
  import { Avatar } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { initialsOf } from "#lib/utils/guardian.ts";

  type Child = { id: string; name: string };
  type Props = { children: readonly Child[]; selected: string; onselect: (studentId: string) => void };

  let { children, selected, onselect }: Props = $props();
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
    </button>
    {#each children as child (child.id)}
      <button type="button" class="choice" class:on={selected === child.id} role="radio" aria-checked={selected === child.id} onclick={() => onselect(child.id)}>
        <Avatar text={initialsOf(child.name)} />
        <span class="name">{child.name}</span>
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
    font-weight: 600;
  }
</style>
