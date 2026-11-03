<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { IconButton, TextInput } from "#lib/components/ui/index.ts";
  import { AttendanceText } from "#lib/constants/copy.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import { holidays } from "#lib/stores/holidays.svelte.ts";
  import { isIsoDate, shiftSchoolDay } from "#lib/utils/school-date.ts";

  // min is the first day of the active academic year, once it is known.
  type Props = { date: string; today: string; min?: string; onpick: (date: string) => void };

  let { date, today, min, onpick }: Props = $props();

  // A date from the address can be anything; the arrows only work from a real day.
  const valid = $derived(isIsoDate(date));
  // The arrows skip weekends and holidays.
  const previous = $derived(valid ? shiftSchoolDay(date, -1, holidays.isHoliday) : date);
  const next = $derived(valid ? shiftSchoolDay(date, 1, holidays.isHoliday) : date);
</script>

<div class="date-bar">
  <IconButton
    label={AttendanceText.PREVIOUS_DAY}
    icon={ChevronLeft}
    disabled={!valid || (min !== undefined && previous < min)}
    onclick={() => onpick(previous)}
  />
  <div class="picker">
    <TextInput
      id="attendance-date"
      label={AttendanceText.DATE_LABEL}
      type={InputType.DATE}
      {min}
      max={today}
      hideLabel
      value={valid ? date : ""}
      oninput={(value) => value && onpick(value)}
    />
  </div>
  <IconButton label={AttendanceText.NEXT_DAY} icon={ChevronRight} disabled={!valid || next > today} onclick={() => onpick(next)} />
</div>

<style lang="scss">
  .date-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .picker {
    min-width: 10rem;
  }

</style>
