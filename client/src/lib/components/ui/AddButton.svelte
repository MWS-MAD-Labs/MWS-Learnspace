<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { ButtonLabel } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import Button from "./Button.svelte";

  // The one way to add something: an outline button with a plus and the word Add, at the far right of its header.
  // `label` says what is added ("Add Holiday"), for the tooltip and screen readers.
  type Props = { label: string; size?: ButtonSize; disabled?: boolean; onclick: () => void };

  let { label, size = ButtonSize.DEFAULT, disabled = false, onclick }: Props = $props();
</script>

<Button label={ButtonLabel.ADD} variant={ButtonVariant.OUTLINE} {size} leading={Plus} ariaLabel={label} title={label} {disabled} {onclick} />
