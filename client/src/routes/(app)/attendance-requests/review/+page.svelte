<script lang="ts">
  import AttendanceRequestsPage from "#lib/components/attendance-requests/AttendanceRequestsPage.svelte";
  import { CorrectionScope } from "#lib/constants/attendance.ts";
  import { AttendanceRequestsState } from "#lib/stores/attendance-requests.svelte.ts";

  // The layout only shows this page to someone who may review, and sends anyone else away.
  const requests = new AttendanceRequestsState(CorrectionScope.REVIEW);
</script>

<AttendanceRequestsPage {requests} />
