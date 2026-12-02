<script lang="ts">
  import { WandSparkles } from "@lucide/svelte";
  import ReportFillDialog from "./ReportFillDialog.svelte";
  import { Button } from "#lib/components/ui/index.ts";
  import { ReportFillText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassReportFillState, type FillSource } from "#lib/stores/class-report-fill.svelte.ts";

  // The button of a class report that puts the texts of Narrative Texts into the students, with the plan it shows first. The page offers it only to who writes.
  let { classId, source, studentIds, onfilled }: { classId: string; source: FillSource; studentIds: () => string[]; onfilled: () => void } = $props();

  // svelte-ignore state_referenced_locally
  const fill = new ClassReportFillState(classId, source, studentIds, onfilled);
</script>

<div class="bar"><Button label={ReportFillText.BUTTON} icon={WandSparkles} variant={ButtonVariant.OUTLINE} onclick={() => void fill.show()} /></div>
<ReportFillDialog {fill} />

<style lang="scss">
  .bar {
    display: flex;
    justify-content: flex-end;
  }
</style>
