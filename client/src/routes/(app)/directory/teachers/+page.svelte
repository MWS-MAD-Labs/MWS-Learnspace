<script lang="ts">
  import { onMount } from "svelte";
  import TeacherDirectoryTable from "#lib/components/directory/TeacherDirectoryTable.svelte";
  import { ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { DirectoryText } from "#lib/constants/copy.ts";
  import { DirectoryTeacherState } from "#lib/stores/directory-list.svelte.ts";
  const teachers = new DirectoryTeacherState();
  onMount(() => teachers.load());
</script>

{#if teachers.status === LoadStatus.OK}<TeacherDirectoryTable {teachers} />
{:else if teachers.status === LoadStatus.LOADING}<InlineLoader label={DirectoryText.TEACHERS} />
{:else}<ErrorState title={DirectoryText.FAILED} onretry={() => teachers.load()} />{/if}
