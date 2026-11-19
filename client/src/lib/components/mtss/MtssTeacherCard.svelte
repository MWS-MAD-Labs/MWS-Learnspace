<script lang="ts">
  import { Card } from "#lib/components/ui/index.ts";
  import { TEACHER_ROLE_LABEL } from "#lib/constants/academic.ts";
  import { MtssText } from "#lib/constants/copy.ts";
  import type { MtssClassDetail } from "#lib/validation/mtss.ts";

  let { detail }: { detail: MtssClassDetail } = $props();
</script>

<Card>
  <h2>{MtssText.TEACHERS_TITLE}</h2>
  {#if detail.teachers.length === 0}
    <p class="muted">{MtssText.TEACHERS_NONE}</p>
  {:else}
    <ul class="teachers">
      {#each detail.teachers as teacher (teacher.person_id + teacher.role + (teacher.subject ?? ""))}
        <li>
          <span class="name">{teacher.name}</span>
          <span class="muted">{TEACHER_ROLE_LABEL[teacher.role]}{teacher.subject ? ` (${teacher.subject})` : ""}</span>
        </li>
      {/each}
    </ul>
  {/if}
</Card>

<style lang="scss">
  h2 {
    margin: 0 0 var(--space-3);
    font-size: var(--text-base);
  }

  .teachers {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
  }

  .name {
    font-weight: 500;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
