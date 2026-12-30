<script lang="ts">
  import { ListPopover } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { SUPPORT_LABEL, supportStated, type SupportKind } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";

  // What a session points at when it says "as stated in Services": the count, which opens the list, or a word that nothing is stated there yet.
  type Props = { id: string; kind: SupportKind; services: IepProgramContent["SERVICES"] };

  let { id, kind, services }: Props = $props();
  const groups = $derived(supportStated(services, kind));
  const count = $derived(groups.reduce((sum, group) => sum + group.items.length, 0));
</script>

{#if count > 0}
  <ListPopover {id} label="{count} {IepProgramText.IN_SERVICES}" dialogLabel="{SUPPORT_LABEL[kind]}: {IepProgramFieldText.SUPPORT}" {groups} />
{:else}
  <span class="none">{IepProgramText.NOTHING_STATED_BEFORE} {SUPPORT_LABEL[kind]} {IepProgramText.NOTHING_STATED_AFTER}</span>
{/if}

<style lang="scss">
  .none {
    color: var(--color-text-muted);
  }
</style>
