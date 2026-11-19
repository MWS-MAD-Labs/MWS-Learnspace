<script lang="ts">
  import { Card } from "#lib/components/ui/index.ts";
  import { MtssText } from "#lib/constants/copy.ts";
  import { teacherGroups } from "#lib/utils/mtss.ts";
  import type { MtssClassDetail } from "#lib/validation/mtss.ts";

  let { detail }: { detail: MtssClassDetail } = $props();

  const groups = $derived(teacherGroups(detail.teachers));
</script>

<Card>
  <h2>{MtssText.TEACHERS_TITLE} ({detail.teachers.length})</h2>
  {#if groups.length === 0}
    <p class="muted">{MtssText.TEACHERS_NONE}</p>
  {:else}
    <div class="groups">
      {#each groups as group (group.role)}
        <section class="group" aria-label={group.label}>
          <h3>{group.label}</h3>
          <ul class="chips">
            {#each group.teachers as teacher (teacher.person_id + (teacher.subject ?? ""))}
              <li class="chip">
                <span class="name">{teacher.name}</span>
                {#if teacher.subject}
                  <span class="subject">{teacher.subject}</span>
                {/if}
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
  {/if}
</Card>

<style lang="scss">
  h2 {
    margin: 0 0 var(--space-3);
    font-size: var(--text-base);
  }

  h3 {
    margin: 0 0 var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .groups {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chip {
    display: inline-flex;
    align-items: baseline;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
  }

  .name {
    font-weight: 500;
  }

  .subject,
  .muted {
    margin: 0;
    color: var(--color-text-muted);
  }
</style>
