<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { TextEditText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { mayClearText } from "#lib/stores/text-confirm.ts";
  import IconButton from "./IconButton.svelte";

  // Empties the box being written, after asking. It is there only while something is written, and nothing is saved until the section is.
  let { current, onclear }: { current: string; onclear: () => void } = $props();

  async function clear() {
    if (await mayClearText()) onclear();
  }
</script>

{#if current.trim() !== ""}
  <IconButton label={TextEditText.CLEAR} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void clear()} />
{/if}
