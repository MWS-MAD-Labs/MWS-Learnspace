<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import InterventionStats from "#lib/components/mtss/InterventionStats.svelte";
  import { InterventionText } from "#lib/constants/copy.ts";
  import { classInterventionsRoute } from "#lib/constants/routes.ts";
  import { MtssInterventionsState } from "#lib/stores/mtss-interventions.svelte.ts";

  // How many interventions of the class are in each status, with the way to the list. Only for whoever reads MTSS.
  const classId = $derived(page.params.id ?? "");
  const list = $derived(new MtssInterventionsState(classId));

  $effect(() => {
    const current = list;
    untrack(() => void current.loadCounts());
  });
</script>

<InterventionStats {list} />
<p class="more"><a href={classInterventionsRoute(classId)}>{InterventionText.OPEN_LIST}</a></p>

<style lang="scss">
  .more {
    margin: 0;
  }

  // The way to the list is a button, not a line of text.
  a {
    @include button-base;
    display: inline-flex;
    padding: 0 var(--space-5);
    border: 1px solid var(--color-primary);
    background: transparent;
    color: var(--color-primary);
    text-decoration: none;

    &:hover,
    &:focus-visible {
      background: var(--color-primary-soft);
    }
  }
</style>
