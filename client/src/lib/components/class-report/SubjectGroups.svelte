<script lang="ts">
  import { CollapsibleGroup } from "#lib/components/ui/index.ts";
  import { defaultOpenGroups, reportGroups } from "#lib/utils/class-report.ts";
  import type { SubjectCardData } from "#lib/utils/subject-cards.ts";
  import SubjectCard from "./SubjectCard.svelte";

  // The cards of a class report in groups that fold: what the person writes, what Homeroom holds, then the pillars. The same for every kind of report.
  let { cards, hint, writtenBy, idPrefix }: { cards: readonly SubjectCardData[]; hint: string; writtenBy: string; idPrefix: string } = $props();

  const groups = $derived(reportGroups(cards, (card) => card.can_write, (card) => card.pillar));
  // What is folded: set by the person; until they choose, the first view of the groups.
  let folded = $state<Record<string, boolean>>({});
  const openOf = (key: string) => folded[key] ?? defaultOpenGroups(groups)[key] ?? true;
</script>

<p class="hint">{hint}</p>
{#each groups as group (group.key)}
  <CollapsibleGroup id="{idPrefix}-{group.key}" title={group.label} count={group.items.length} open={openOf(group.key)} ontoggle={(next) => (folded[group.key] = next)}>
    <ul class="cards">
      {#each group.items as card (card.id)}
        <SubjectCard {card} {writtenBy} {idPrefix} />
      {/each}
    </ul>
  </CollapsibleGroup>
{/each}

<style lang="scss">
  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
