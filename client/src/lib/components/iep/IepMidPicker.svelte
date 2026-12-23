<script lang="ts">
  import { onMount } from "svelte";
  import IepPeriodPicker from "./IepPeriodPicker.svelte";
  import { IepMidText, IepPeriodPickerText } from "#lib/constants/copy.ts";
  import { IepSemesterReportsState } from "#lib/stores/iep-semester-reports.svelte.ts";
  import { midRows } from "#lib/utils/iep-period-picker.ts";

  // The mid semester reports of the student: the one looked at is the newest until another is chosen.
  let { studentId, selected, onselect }: { studentId: string; selected: string | null; onselect: (id: string) => void } = $props();
  // svelte-ignore state_referenced_locally
  const reports = new IepSemesterReportsState(studentId);
  const rows = $derived(midRows(reports.items));

  onMount(() => void reports.load());
</script>

<IepPeriodPicker id="iep-mids" label={IepMidText.MID_SEMESTERS} {rows} selected={selected ?? rows.at(-1)?.key ?? ""} previousLabel={IepPeriodPickerText.PREVIOUS_REPORT} nextLabel={IepPeriodPickerText.NEXT_REPORT} {onselect} />
