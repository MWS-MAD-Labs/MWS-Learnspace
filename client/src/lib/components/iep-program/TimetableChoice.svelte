<script lang="ts">
  import { Switch } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText } from "#lib/constants/copy.ts";
  import { SwitchSize } from "#lib/constants/ui.ts";

  // The choice under a duration or a frequency that leaves it to the timetable of the school; one look for both, a small switch.
  type Props = { id: string; checked: boolean; onchange: (checked: boolean) => void };

  let { id, checked, onchange }: Props = $props();
</script>

<Switch {id} label={IepProgramFieldText.AS_TIMETABLE} {checked} size={SwitchSize.COMPACT} {onchange} />
