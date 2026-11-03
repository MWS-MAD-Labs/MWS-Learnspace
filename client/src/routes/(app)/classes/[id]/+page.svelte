<script lang="ts">
  import { page } from "$app/state";
  import StudentTable from "#lib/components/classes/StudentTable.svelte";
  import { Button, EmptyState, InlineLoader } from "#lib/components/ui/index.ts";
  import { CLASS_STUDENT_COLUMNS, LoadStatus } from "#lib/constants/academic.ts";
  import { ButtonLabel, ClassText } from "#lib/constants/copy.ts";
  import { ClassDetailState } from "#lib/stores/class-detail.svelte.ts";

  const detail = $derived(new ClassDetailState(page.params.id ?? ""));

  $effect(() => {
    detail.load();
  });
</script>

{#if detail.status === LoadStatus.OK}
  {#if detail.view.total === 0}
    <EmptyState title={ClassText.NO_STUDENTS} />
  {:else}
    <StudentTable id="class-students" view={detail.view} columns={CLASS_STUDENT_COLUMNS} caption={ClassText.TITLE} />
  {/if}
{:else if detail.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if detail.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if detail.status === LoadStatus.UNAVAILABLE}
  <EmptyState title={ClassText.FAILED_TITLE} message={ClassText.FAILED_MESSAGE}>
    {#snippet action()}
      <Button label={ButtonLabel.TRY_AGAIN} onclick={() => detail.load()} />
    {/snippet}
  </EmptyState>
{:else}
  <InlineLoader label={ClassText.STUDENTS_LOADING} />
{/if}
