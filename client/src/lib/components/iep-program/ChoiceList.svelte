<script lang="ts">
  import ChecklistPanel from "./ChecklistPanel.svelte";

  // Choose any of a list of the school. A label the IEP holds that was taken off the list stays as a choice, marked.
  type Props = { id: string; legend: string; options: { value: string; label: string; retired: boolean }[]; values: readonly string[]; onchange: (values: string[]) => void };

  let { id, legend, options, values, onchange }: Props = $props();
</script>

<ChecklistPanel {id} {legend} {options} {values} {onchange} />
