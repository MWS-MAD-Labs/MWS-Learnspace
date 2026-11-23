<script lang="ts">
  import type { Component } from "svelte";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { PLAN_ID } from "../iep-fixtures.ts";
  import { provideIepStudent } from "#lib/stores/iep-student-context.ts";

  // A tab of a student without its layout: gives it the state the layout would.
  let { component: Page, onstudent }: { component: Component; onstudent?: (student: IepDesignState) => void } = $props();

  const student = new IepDesignState("", () => "");
  student.planId = PLAN_ID;
  provideIepStudent(student);
  $effect.pre(() => {
    onstudent?.(student);
  });
</script>

<Page />
