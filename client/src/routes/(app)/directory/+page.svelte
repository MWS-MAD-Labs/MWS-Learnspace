<script lang="ts">
  import { onMount } from "svelte";
  import StudentDirectoryTable from "#lib/components/directory/StudentDirectoryTable.svelte";
  import { ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { DirectoryText } from "#lib/constants/copy.ts";
  import { DirectoryStudentState } from "#lib/stores/directory-list.svelte.ts";
  const students = new DirectoryStudentState();
  onMount(() => students.load());
</script>

{#if students.status === LoadStatus.OK}<StudentDirectoryTable {students} />
{:else if students.status === LoadStatus.LOADING}<InlineLoader label={DirectoryText.STUDENTS} />
{:else}<ErrorState title={DirectoryText.FAILED} onretry={() => students.load()} />{/if}
