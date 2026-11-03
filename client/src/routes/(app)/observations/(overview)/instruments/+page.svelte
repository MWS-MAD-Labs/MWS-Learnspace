<script lang="ts">
  import { onMount } from "svelte";
  import InstrumentDialog from "#lib/components/observations/InstrumentDialog.svelte";
  import InstrumentTable from "#lib/components/observations/InstrumentTable.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { InstrumentText, ObservationText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { InstrumentsState } from "#lib/stores/instruments.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const allowed = session.user?.permissions.includes(Permission.OBSERVATION_MANAGE) ?? false;
  const instruments = new InstrumentsState();

  onMount(() => {
    if (allowed) instruments.load();
  });
</script>

{#if !allowed || instruments.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ObservationText.FORBIDDEN_TITLE} message={ObservationText.FORBIDDEN_MESSAGE} />
{:else if instruments.status === LoadStatus.OK}
  <div class="bar">
    <Button label={InstrumentText.NEW} onclick={() => instruments.openNew()} />
  </div>
  <InstrumentTable {instruments} />
  <InstrumentDialog {instruments} />
{:else if instruments.status === LoadStatus.UNAVAILABLE || instruments.status === LoadStatus.NOT_FOUND}
  <ErrorState title={InstrumentText.FAILED_TITLE} onretry={() => instruments.load()} />
{:else}
  <InlineLoader label={InstrumentText.LOADING} />
{/if}

<style lang="scss">
  .bar {
    display: flex;
    justify-content: flex-end;
  }
</style>
