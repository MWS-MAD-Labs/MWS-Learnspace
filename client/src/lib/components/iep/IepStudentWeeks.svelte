<script lang="ts">
  import IepWeekPanel from "#lib/components/iep/IepWeekPanel.svelte";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { planMonths, weeksOfMonth } from "#lib/utils/iep.ts";

  // The card of the weeks of the student, from what the layout of the student has read. Where a week leads is for the page to say.
  let { onpick }: { onpick: (day: string | null) => void } = $props();

  const student = useIepStudent();
  const months = $derived(planMonths(student.calendar, student.plans));
  const month = $derived(student.weekMonth ?? student.design?.plan?.month ?? "");
</script>

<IepWeekPanel
  {months}
  {month}
  weeks={weeksOfMonth(student.calendar, student.plans, month)}
  selected={student.weekLooked}
  away={!student.isThisWeek}
  onselect={(start) => onpick(start)}
  onmonth={(next) => student.setWeekMonth(next)}
  onthisweek={() => onpick(null)}
/>
