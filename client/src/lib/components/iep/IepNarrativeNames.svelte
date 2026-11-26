<script lang="ts">
  import { UserPlus } from "@lucide/svelte";
  import { ActionsMenu } from "#lib/components/ui/index.ts";
  import { IepNarrativeText } from "#lib/constants/copy.ts";

  // What is known of this student, one by one as it is written (Seira, Bu Rina, Ibu Sari), to put one of them into the narrative: the one subject
  // teacher among several, the homeroom teacher, the principal, a parent. It goes on at the end of what is written.
  let { facts, oninsert }: { facts: { label: string; value: string }[]; oninsert: (value: string) => void } = $props();
</script>

{#if facts.length > 0}
  <ActionsMenu id="narrative-facts" label={IepNarrativeText.INSERT_NAME} icon={UserPlus} items={facts.map((fact) => ({ label: fact.label, action: () => oninsert(fact.value) }))} />
{/if}
