<script lang="ts">
  import { BookText } from "@lucide/svelte";
  import { Button, Dialog, IconButton, RadioGroup } from "#lib/components/ui/index.ts";
  import { fetchLevelTexts } from "#lib/api/class-report-api.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { LEVEL_TEXT_TITLE, LevelTextText, REPORT_TEXT_FIELD_LABEL, type ReportTextField, type ReportTextKind } from "#lib/constants/class-report.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { REPORT_LEVELS_OF_TEXT } from "#lib/stores/class-report-texts.svelte.ts";
  import { resolveText, textMaxOf } from "#lib/utils/class-report-texts.ts";
  import { fillTokens, type NarrativeValues } from "#lib/utils/iep-narrative-tokens.ts";
  import { mayReplaceText } from "#lib/stores/text-confirm.ts";
  import type { ClassReportLevelText } from "#lib/validation/class-report.ts";

  // The words the teacher keeps for a part of a report, put into what is written of a student: the text is copied over what is written, and the teacher changes
  // it before it is saved. A part with levels asks which level; the others have one text. The text for the subject is used first, then the one for every subject.
  // `suggested` is the level the student was marked at, if any. `values` are the words of the student that the tokens of a text are replaced with.
  // `current` is what is written now: the text replaces it, after asking when there is something.
  let {
    kind,
    field,
    subjectId = null,
    gradeId = null,
    leveled = false,
    suggested = null,
    values,
    current = "",
    oninsert,
  }: { kind: ReportTextKind; field: ReportTextField; subjectId?: string | null; gradeId?: string | null; leveled?: boolean; suggested?: number | null; values?: Partial<NarrativeValues>; current?: string; oninsert: (words: string) => void } = $props();

  const uid = $derived(`${kind}-${field}-${subjectId ?? "all"}`);
  const label = $derived(`${LevelTextText.INSERT}: ${REPORT_TEXT_FIELD_LABEL[field]}`);
  let open = $state(false);
  let items = $state<ClassReportLevelText[]>([]);
  let chosen = $state("");

  const levels = $derived(leveled ? REPORT_LEVELS_OF_TEXT : ([0] as const));
  const textOf = (level: number) => resolveText(items, field, level, subjectId, gradeId)?.text;
  const options = $derived(
    REPORT_LEVELS_OF_TEXT.map((level) => {
      const text = textOf(level);
      return { value: String(level), label: `${LEVEL_TEXT_TITLE[level]}${suggested === level ? ` (${LevelTextText.SUGGESTED})` : ""}`, detail: text ?? LevelTextText.NOT_WRITTEN, disabled: text === undefined };
    }),
  );
  const picked = $derived(leveled ? (textOf(Number(chosen)) ?? null) : (textOf(0) ?? null));
  // What the box will hold: the text with the words of the student put in, as the teacher will see it, and how it stands against the most the box holds.
  const max = $derived(textMaxOf(field));
  const filled = $derived(picked ? fillTokens(picked, values ?? {}) : null);
  const tooLong = $derived(filled !== null && filled.length > max);

  async function show() {
    open = true;
    chosen = "";
    const result = await fetchLevelTexts(kind);
    if (result.status === LoadStatus.OK) items = result.data;
    if (leveled && suggested !== null && levels.includes(suggested as never) && textOf(suggested) !== undefined) chosen = String(suggested);
  }

  async function insert() {
    if (!picked || !(await mayReplaceText(current.trim() !== ""))) return;
    oninsert(filled!);
    open = false;
  }
</script>

<IconButton {label} icon={BookText} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void show()} />

<Dialog id="insert-{uid}" title={LevelTextText.INSERT_TITLE} {open} onclose={() => (open = false)}>
  <div class="body">
    <p class="hint">{leveled ? LevelTextText.INSERT_HINT : LevelTextText.INSERT_PART_HINT}</p>
    {#if leveled}
      <div class="choices">
        <RadioGroup id="choice-{uid}" legend={LevelTextText.INSERT_TITLE} {options} value={chosen} stacked showLegend={false} onchange={(value) => (chosen = value)} />
      </div>
    {/if}
    {#if filled !== null}
      <section class="preview" aria-label={LevelTextText.PREVIEW}>
        <h3>{LevelTextText.PREVIEW}</h3>
        <p class="text">{filled}</p>
        <p class="count" class:over={tooLong}>{filled.length}/{max}</p>
      </section>
      {#if tooLong}<p class="hint" role="alert">{LevelTextText.TOO_LONG}</p>{/if}
    {:else if !leveled}
      <p class="text">{LevelTextText.NOT_WRITTEN}</p>
    {/if}
  </div>
  {#snippet footer()}
    <Button label={LevelTextText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={() => (open = false)} />
    <Button label={LevelTextText.INSERT_CONFIRM} disabled={!picked || tooLong} onclick={() => void insert()} />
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

  .text {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .preview {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-height: min(16rem, 35vh);
    overflow-y: auto;
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);

    h3 {
      margin: 0;
      font-size: var(--text-sm);
    }
  }

  .count {
    margin: 0;
    align-self: flex-end;
    color: var(--color-text-muted);
    font-size: var(--text-xs);

    &.over {
      color: var(--color-danger);
    }
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
