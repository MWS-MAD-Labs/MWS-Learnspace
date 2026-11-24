<script lang="ts">
  import type { Component } from "svelte";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { provideIepStudent } from "#lib/stores/iep-student-context.ts";
  import type { IepCalendarWeek, IepDesign, IepPlanItem } from "#lib/validation/iep.ts";
  import { IEP_STUDENT_ID } from "../iep-fixtures.ts";

  // A tab of a student with the plan already read, as the layout leaves it: no request is made for the plan.
  let { component: Page, design, calendar = [], plans = [], today = "2026-11-12" }: { component: Component; design: IepDesign; calendar?: IepCalendarWeek[]; plans?: IepPlanItem[]; today?: string } = $props();

  // The props are fixed for a test: they are read once.
  /* svelte-ignore state_referenced_locally */
  const student = new IepDesignState(IEP_STUDENT_ID, () => today);
  /* svelte-ignore state_referenced_locally */
  student.design = design;
  /* svelte-ignore state_referenced_locally */
  student.planId = design.plan?.id ?? null;
  student.status = LoadStatus.OK;
  /* svelte-ignore state_referenced_locally */
  student.calendar = calendar;
  /* svelte-ignore state_referenced_locally */
  student.plans = plans;
  provideIepStudent(student);
</script>

<Page />
