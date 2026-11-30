<script lang="ts">
  import { BookText } from "@lucide/svelte";
  import { Button, Dialog, IconButton, RadioGroup } from "#lib/components/ui/index.ts";
  import { fetchLevelTexts } from "#lib/api/class-report-api.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { LEVEL_TEXT_TITLE, LevelTextText } from "#lib/constants/class-report.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { REPORT_LEVELS_OF_TEXT } from "#lib/stores/class-report-texts.svelte.ts";
  import { fillTokens, type NarrativeValues } from "#lib/utils/iep-narrative-tokens.ts";
  import { mayReplaceText } from "#lib/stores/text-confirm.ts";
  import type { ClassReportLevelText } from "#lib/validation/class-report.ts";

  // The text of the teacher for each level, put into what is written of the student: a level is chosen, its text is copied below what is written, and
  // the teacher changes it before it is saved. The texts are written on their own page. `suggested` is the level the student was marked at, if any.
  // `values` are the words of the student that the tokens of a text are replaced with.
  // `current` is what is written now: the text replaces it, after asking when there is something.
  let { suggested, values, current = "", oninsert }: { suggested: number | null; values?: Partial<NarrativeValues>; current?: string; oninsert: (words: string) => void } = $props();

  let open = $state(false);
  let items = $state<ClassReportLevelText[]>([]);
  let chosen = $state("");

  const options = $derived(
    REPORT_LEVELS_OF_TEXT.map((level) => {
      const text = items.find((item) => item.level === level)?.text;
      return { value: String(level), label: `${LEVEL_TEXT_TITLE[level]}${suggested === level ? ` (${LevelTextText.SUGGESTED})` : ""}`, detail: text ?? LevelTextText.NOT_WRITTEN, disabled: text === undefined };
    }),
  );
  const picked = $derived(items.find((item) => String(item.level) === chosen) ?? null);

  async function show() {
    open = true;
    chosen = "";
    const result = await fetchLevelTexts();
    if (result.status === LoadStatus.OK) items = result.data;
    if (suggested !== null && items.some((item) => item.level === suggested)) chosen = String(suggested);
  }

  async function insert() {
    if (!picked || !(await mayReplaceText(current.trim() !== ""))) return;
    oninsert(fillTokens(picked.text, values ?? {}));
    open = false;
  }
</script>

<IconButton label={LevelTextText.INSERT} icon={BookText} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void show()} />

<Dialog id="report-level-insert" title={LevelTextText.INSERT_TITLE} {open} onclose={() => (open = false)}>
  <div class="body">
    <p class="hint">{LevelTextText.INSERT_HINT}</p>
    <div class="choices">
      <RadioGroup id="report-level-choice" legend={LevelTextText.INSERT_TITLE} {options} value={chosen} stacked showLegend={false} onchange={(value) => (chosen = value)} />
    </div>
  </div>
  {#snippet footer()}
    <Button label={LevelTextText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={() => (open = false)} />
    <Button label={LevelTextText.INSERT_CONFIRM} disabled={!picked} onclick={() => void insert()} />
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
