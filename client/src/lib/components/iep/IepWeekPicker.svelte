<script lang="ts">
  import IepPeriodPicker from "./IepPeriodPicker.svelte";
  import { Button, Select } from "#lib/components/ui/index.ts";
  import { IepPeriodPickerText, IepPlanText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { openMonths, weekRows } from "#lib/utils/iep-period-picker.ts";

  // The weeks of the student, from what the layout of the student has read. Where a week leads is for the page to say.
  let { onpick }: { onpick: (day: string | null) => void } = $props();

  const student = useIepStudent();
  const weeks = $derived(weekRows(student.calendar, student.plans));
  const month = $derived(weeks.find((week) => week.key === student.weekLooked)?.month ?? student.design?.plan?.month ?? "");
  const months = $derived(openMonths(student.calendar, student.plans, weeks));

  // Another month opens on its first week that has a plan.
  const pickMonth = (value: string) => {
    const first = weeks.find((week) => week.month === value && !week.disabled);
    if (value !== month && first) onpick(first.key);
  };
</script>

<IepPeriodPicker id="iep-weeks" label={IepPlanText.SWITCH} rows={weeks.filter((week) => week.month === month)} steps={weeks} selected={student.weekLooked} previousLabel={IepPeriodPickerText.PREVIOUS_WEEK} nextLabel={IepPeriodPickerText.NEXT_WEEK} onselect={(start) => onpick(start)}>
  {#snippet before()}
    {#if months.length > 1}
      <div class="month"><Select id="iep-weeks-month" label={IepPlanText.MONTH} hideLabel options={months} value={month} onchange={pickMonth} /></div>
    {/if}
  {/snippet}
  {#snippet after()}
    {#if !student.isThisWeek}<Button label={IepPlanText.THIS_WEEK} variant={ButtonVariant.GHOST} onclick={() => onpick(null)} />{/if}
  {/snippet}
</IepPeriodPicker>

<style lang="scss">
  .month {
    min-width: 11rem;
  }
</style>
