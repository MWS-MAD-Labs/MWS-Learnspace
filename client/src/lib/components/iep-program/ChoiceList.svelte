<script lang="ts">
  import { CheckboxGroup } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";

  // Choose any of a list of the school. A label the IEP holds that was taken off the list stays as a choice, marked.
  type Props = { id: string; legend: string; options: { value: string; label: string; retired: boolean }[]; values: readonly string[]; onchange: (values: string[]) => void };

  let { id, legend, options, values, onchange }: Props = $props();

  const shown = $derived(options.map((option) => ({ value: option.value, label: option.retired ? `${option.label} (${IepProgramText.RETIRED})` : option.label })));
</script>

<CheckboxGroup {id} {legend} options={shown} {values} {onchange} />
