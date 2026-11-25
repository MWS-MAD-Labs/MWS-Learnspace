<script lang="ts">
  import IepReportPanel from "#lib/components/iep/IepReportPanel.svelte";
  import { IEP_STUDENT_ID } from "../iep-fixtures.ts";
  import { panelProps } from "./iep-report-panel-props.ts";
</script>

<IepReportPanel studentId={IEP_STUDENT_ID} report={panelProps.given} withNarrative={panelProps.withNarrative} />
