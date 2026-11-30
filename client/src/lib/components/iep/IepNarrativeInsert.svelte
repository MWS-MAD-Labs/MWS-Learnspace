<script lang="ts">
  import { BookText } from "@lucide/svelte";
  import { Button, Dialog, IconButton, RadioGroup } from "#lib/components/ui/index.ts";
  import { fetchNarrativeTemplates } from "#lib/api/iep-narrative-api.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepNarrativeText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { NARRATIVE_SCORES } from "#lib/stores/iep-narrative-templates.svelte.ts";
  import { scoreChoiceLabel } from "#lib/utils/iep-evidence.ts";
  import { suggestedScores } from "#lib/utils/iep-narrative.ts";
  import { fillTokens, type NarrativeValues } from "#lib/utils/iep-narrative-tokens.ts";
  import { mayReplaceText } from "#lib/stores/text-confirm.ts";
  import type { NarrativeTemplate } from "#lib/validation/iep-narrative.ts";
  import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";

  // The text of the teacher for each score, put into the narrative of this student: a score is chosen, its text is copied below what is written,
  // and the teacher changes it in the narrative before it is saved. The texts are written on their own page. The score the goals ended on is named as suggested.
  // `values` are the words of the student that the tokens of a text are replaced with.
  // `current` is what is written now: the text replaces it, after asking when there is something.
  let { snapshot, values, current = "", oninsert }: { snapshot?: Pick<IepReportSnapshot, "goals">; values?: Partial<NarrativeValues>; current?: string; oninsert: (words: string) => void } = $props();

  let open = $state(false);
  let items = $state<NarrativeTemplate[]>([]);
  let chosen = $state<string>("");

  const suggested = $derived(suggestedScores(snapshot));
  const options = $derived(
    NARRATIVE_SCORES.map((score) => {
      const text = items.find((item) => item.score === score)?.text;
      return { value: String(score), label: `${scoreChoiceLabel(String(score))}${suggested.includes(score) ? ` (${IepNarrativeText.SUGGESTED})` : ""}`, detail: text ?? IepNarrativeText.NOT_WRITTEN, disabled: text === undefined };
    }),
  );
  const picked = $derived(items.find((item) => String(item.score) === chosen) ?? null);

  async function show() {
    open = true;
    chosen = "";
    const result = await fetchNarrativeTemplates();
    if (result.status === LoadStatus.OK) items = result.data;
    const first = suggested.find((score) => items.some((item) => item.score === score));
    if (first !== undefined) chosen = String(first);
  }

  async function insert() {
    if (!picked || !(await mayReplaceText(current.trim() !== ""))) return;
    oninsert(fillTokens(picked.text, values ?? {}));
    open = false;
  }
</script>

<IconButton label={IepNarrativeText.INSERT} icon={BookText} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void show()} />

<Dialog id="iep-narrative-insert" title={IepNarrativeText.INSERT_TITLE} {open} onclose={() => (open = false)}>
  <div class="body">
    <p class="hint">{IepNarrativeText.INSERT_HINT}</p>
    <div class="choices">
      <RadioGroup id="iep-narrative-choice" legend={IepNarrativeText.INSERT_TITLE} {options} value={chosen} stacked showLegend={false} onchange={(value) => (chosen = value)} />
    </div>
  </div>
  {#snippet footer()}
    <Button label={IepNarrativeText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={() => (open = false)} />
    <Button label={IepNarrativeText.INSERT_CONFIRM} disabled={!picked} onclick={() => void insert()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
  }

  // Many words in a text must not stretch the dialog: the choices scroll inside it.
  .choices {
    max-height: min(24rem, 55vh);
    overflow-y: auto;
    padding-right: var(--space-1);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
