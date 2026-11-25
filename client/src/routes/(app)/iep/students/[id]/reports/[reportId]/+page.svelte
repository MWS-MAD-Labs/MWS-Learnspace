<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { fetchReport } from "#lib/api/iep-report-api.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { reportHomeRoute } from "#lib/utils/iep.ts";

  // There is no page of a report: it is told, decided on and sent on the page of its period. An old address, such as one in an email or a
  // bookmark, goes there.
  let status = $state<LoadStatus>(LoadStatus.LOADING);
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);

  async function go() {
    status = LoadStatus.LOADING;
    const result = await fetchReport(page.params.reportId ?? "");
    if (result.status === LoadStatus.OK) await goto(reportHomeRoute(page.params.id ?? "", result.data), { replaceState: true });
    else status = result.status;
  }

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) void go();
  });
</script>

{#if allowed}
  {#if status === LoadStatus.FORBIDDEN || status === LoadStatus.NOT_FOUND}
    <EmptyState title={IepReportText.FAILED_TITLE} />
  {:else if status === LoadStatus.UNAVAILABLE}
    <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => go()} />
  {:else}
    <InlineLoader label={IepReportText.LOADING} />
  {/if}
{/if}
