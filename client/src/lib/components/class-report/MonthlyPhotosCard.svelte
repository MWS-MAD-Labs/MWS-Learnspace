<script lang="ts">
  import { Panel } from "#lib/components/ui/index.ts";
  import { MonthlyPageText } from "#lib/constants/class-report.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import type { photoStudents } from "#lib/utils/class-monthly-page.ts";

  // The students still without a photo for the month, each a way to their report, with what is missing.
  let { photos }: { photos: ReturnType<typeof photoStudents> } = $props();
</script>

<Panel title={MonthlyPageText.PHOTOS} heading={PanelHeading.SECTION} meta="{photos.have} {MonthlyPageText.OF} {photos.total} {MonthlyPageText.STUDENTS}">
  {#if photos.students.length === 0}
    <p class="muted">{MonthlyPageText.PHOTOS_DONE}</p>
  {:else}
    <p class="muted">{MonthlyPageText.PHOTOS_NOTE}</p>
    <ul class="rows">
      {#each photos.students as student (student.id)}
        <li><a href={student.href}>{student.name}</a><span class="kind">{student.kinds.join(", ")}</span></li>
      {/each}
    </ul>
  {/if}
</Panel>

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
  }

  .rows {
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      height: 2.25rem;
      border-bottom: 1px solid var(--color-border-subtle);

      &:last-child {
        border-bottom: 0;
      }
    }
  }

  .kind {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
