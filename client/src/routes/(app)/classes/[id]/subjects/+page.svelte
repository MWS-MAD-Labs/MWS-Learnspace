<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import SubjectTable from "#lib/components/classes/SubjectTable.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassSubjectsText, ClassText } from "#lib/constants/copy.ts";
  import { ClassSubjectsState } from "#lib/stores/class-subjects.svelte.ts";

  const subjects = $derived(new ClassSubjectsState(page.params.id ?? ""));

  $effect(() => {
    const current = subjects;
    untrack(() => void current.load());
  });
</script>

{#if subjects.status === LoadStatus.OK}
  <SubjectTable subjects={subjects.subjects} />
{:else if subjects.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if subjects.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if subjects.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ClassSubjectsText.FAILED} onretry={() => subjects.load()} />
{:else}
  <InlineLoader label={ClassSubjectsText.LOADING} />
{/if}
