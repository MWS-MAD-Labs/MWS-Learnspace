<script lang="ts">
  import { IepProgramText } from "#lib/constants/copy.ts";
  import type { IepProgramStatus } from "#lib/constants/iep-program.ts";
  import { PROGRAM_STATUS_LABEL } from "#lib/utils/iep-program.ts";

  // The semesters of the student in a card beside the IEP, as the months are beside the page of a month: the one looked at is marked, and each
  // says where its IEP stands.
  type Props = { items: readonly { id: string; semester: { name: string; start_date: string; end_date: string }; status: IepProgramStatus }[]; selected: string; onselect: (id: string) => void };
  let { items, selected, onselect }: Props = $props();
</script>

<aside class="rail" aria-label={IepProgramText.SEMESTERS}>
  <h2>{IepProgramText.SEMESTERS}</h2>
  <ul>
    {#each items as item (item.id)}
      <li>
        <button type="button" class="semester" class:selected={item.id === selected} aria-current={item.id === selected ? "true" : undefined} title="{item.semester.name}. {item.semester.start_date} {IepProgramText.DATE_TO} {item.semester.end_date}" onclick={() => onselect(item.id)}>
          <span class="name">{item.semester.name}</span>
          <span class="word">{PROGRAM_STATUS_LABEL[item.status]}</span>
        </button>
      </li>
    {/each}
  </ul>
</aside>

<style lang="scss">
  .rail {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .semester {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 2px solid transparent;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      border-color: var(--color-border-strong);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &.selected {
      border-color: var(--color-surface-card);
      box-shadow: 0 0 0 2px var(--color-text);
    }
  }

  .name {
    font-weight: 600;
  }

  .word {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
