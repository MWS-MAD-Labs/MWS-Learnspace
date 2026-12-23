<script lang="ts">
  import { ActionsMenu } from "#lib/components/ui/index.ts";
  import { IepPeriodPickerText, IepProgramText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import type { SectionItem } from "#lib/stores/iep-design.svelte.ts";
  import { sectionLabel } from "#lib/utils/iep-period-picker.ts";

  // The sections of the document below: the ones that hold something have a green dot, and each is a jump to it.
  let { sections }: { sections: readonly SectionItem[] } = $props();
  const items = $derived(
    sections.map((section) => ({
      label: sectionLabel(section),
      mark: section.filled ? ({ label: IepPeriodPickerText.FILLED, tone: BadgeTone.SUCCESS } as const) : undefined,
      action: () => document.getElementById(section.id)?.scrollIntoView({ block: "start" }),
    })),
  );
</script>

<ActionsMenu id="iep-sections" label={IepProgramText.GO_TO_SECTION} text={IepProgramText.INDEX} {items} />
