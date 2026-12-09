<script lang="ts">
  import NarrativeWordsTable from "./NarrativeWordsTable.svelte";
  import { Button, Dialog } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";

  // The words about the student, behind a small button for the page of the narrative.
  let open = $state(false);
</script>

<Button label={ClassNarrativeText.WORDS} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} onclick={() => (open = true)} />
<Dialog id="narrative-words-dialog" title={ClassNarrativeText.TOKENS_TITLE} {open} onclose={() => (open = false)} wide>
  <NarrativeWordsTable />
</Dialog>
