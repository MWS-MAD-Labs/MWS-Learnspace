<script lang="ts">
  import { Pencil, Plus, RotateCcw } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { untrack } from "svelte";
  import IepWeekPhotos from "./IepWeekPhotos.svelte";
  import IepWeekLastField from "./IepWeekLastField.svelte";
  import IepWeekNarrativeSaved from "./IepWeekNarrativeSaved.svelte";
  import NarrativeWords from "#lib/components/class-narrative/NarrativeWords.svelte";
  import { Button, EmptyState, ErrorState, IconButton, InlineLoader, MultiSelect, PointsInput, SegmentedControl, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import { IepBoardMode } from "#lib/constants/iep.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepWeekNarrativeState } from "#lib/stores/iep-week-narrative.svelte.ts";
  import { withPointChanged } from "#lib/utils/points.ts";
  import { canAddNarrativeGroup, fieldOfId, insertAt, type NarrativeFieldKey, type NarrativeTarget } from "#lib/utils/iep-week-narrative.ts";

  // The response, strengths, challenges, note and home-school points of the week, written once for a group of students; #N is each nickname.
  // Read on the Plan tab, where an icon opens the page that writes it (href).
  let { week, previous = null, onphotos, onsaved, href = null, heading = true }: { week: string; previous?: string | null; onphotos?: () => void; onsaved?: () => void; href?: string | null; heading?: boolean } = $props();
  const reading = $derived(href !== null);
  // The boxes whose last week is shown under them, as "group:box".
  let shownLast = $state<string[]>([]);
  const isLast = (group: string, key: NarrativeFieldKey) => shownLast.includes(`${group}:${key}`);
  function toggleLast(group: string, key: NarrativeFieldKey) {
    const id = `${group}:${key}`;
    if (shownLast.includes(id)) shownLast = shownLast.filter((item) => item !== id);
    else {
      shownLast = [...shownLast, id];
      if (previous && !narrative.previous) void narrative.loadPrevious(previous);
    }
  }
  const narrative = new IepWeekNarrativeState();
  narrative.onsaved = () => onsaved?.();
  // The box written in last, for the words about the student to go into: a text or a home-school point.
  let last = $state<NarrativeTarget | null>(null);
  function remember(event: FocusEvent) {
    if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) last = fieldOfId(event.target.id) ?? last;
  }
  function insert(token: string) {
    const target: NarrativeTarget = last ?? { key: narrative.shown[0]?.key ?? "", field: "response_outcome" };
    const id =
      target.field === "home" || target.field === "recommendations"
        ? `week-narrative-${target.key}-${target.field}-${target.index}`
        : `week-narrative-${target.key}-${target.field === "response_outcome" ? "outcome" : target.field === "special_note" ? "note" : target.field}`;
    const box = document.getElementById(id);
    if (!(box instanceof HTMLTextAreaElement || box instanceof HTMLInputElement)) return;
    const next = insertAt(box.value, box.selectionStart ?? box.value.length, box.selectionEnd ?? box.value.length, token);
    if (target.field === "home") {
      const points = narrative.groups.find((group) => group.key === target.key)?.home_school_points ?? [];
      narrative.setPoints(target.key, withPointChanged(points, target.index, next.text, LIMITS.IEP_HOME_POINT_MAX));
    } else if (target.field === "recommendations") {
      const points = narrative.groups.find((group) => group.key === target.key)?.recommendations ?? [];
      narrative.setRecommendations(target.key, withPointChanged(points, target.index, next.text, LIMITS.IEP_RECOMMENDATION_MAX));
    } else narrative.set(target.key, target.field, next.text);
    queueMicrotask(() => {
      box.focus();
      box.setSelectionRange(next.caret, next.caret);
    });
  }
  const modes = [
    { value: IepBoardMode.EVERYONE, label: IepWeekNarrativeText.MODE_EVERYONE },
    { value: IepBoardMode.GROUPS, label: IepWeekNarrativeText.MODE_GROUPS },
  ];
  // Once every student of the week was sent nothing is written here any more: the outcome is only read.
  const allLocked = $derived(!!narrative.data && narrative.data.students.length > 0 && narrative.data.students.every((student) => student.locked));
  $effect(() => {
    const current = week;
    untrack(() => void narrative.load(current));
  });
</script>

<section class="narrative" aria-label={IepWeekNarrativeText.TITLE} onfocusin={remember}>
  <div class="head" class:bare={!heading}>
    {#if heading}<h2>{IepWeekNarrativeText.TITLE}</h2>{/if}
    {#if reading}
      {#if narrative.status === LoadStatus.OK && !!narrative.data && narrative.data.students.length > 0 && !allLocked}
        <IconButton label={IepWeekNarrativeText.EDIT} icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void goto(href!)} />
      {/if}
    {:else if narrative.status === LoadStatus.OK && narrative.viewing && !allLocked && !!narrative.data && narrative.data.students.length > 0}
      <IconButton label={IepWeekNarrativeText.EDIT} icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => narrative.edit()} />
    {:else if narrative.status === LoadStatus.OK && narrative.data && narrative.data.students.length > 0 && !allLocked}
      <div class="controls">
        <SegmentedControl id="iep-narrative-mode" legend={IepWeekNarrativeText.MODE_LEGEND} options={modes} value={narrative.mode} onchange={(value) => narrative.setMode(value)} />
        {#if narrative.mode === IepBoardMode.GROUPS && canAddNarrativeGroup(narrative.groups)}
          <IconButton label={IepWeekNarrativeText.ADD_GROUP} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => narrative.addGroup()} />
        {/if}
        {#if narrative.hasEntries}
          <IconButton label={IepWeekNarrativeText.RESET} icon={RotateCcw} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void narrative.reset()} />
        {/if}
      </div>
    {/if}
  </div>
  {#if narrative.status === LoadStatus.LOADING}
    <InlineLoader label={IepWeekNarrativeText.LOADING} />
  {:else if narrative.status !== LoadStatus.OK}
    <ErrorState title={IepWeekNarrativeText.FAILED} onretry={() => void narrative.load(week)} />
  {:else if !narrative.data || narrative.data.students.length === 0}
    <EmptyState title={IepWeekNarrativeText.NONE} />
  {:else if reading || narrative.viewing || allLocked}
    {#if narrative.savedRows.length > 0}<IepWeekNarrativeSaved rows={narrative.savedRows} />{:else}<EmptyState title={IepWeekNarrativeText.NONE} />{/if}
  {:else}
    <NarrativeWords oninsert={insert} subjects={narrative.data?.subjects ?? []} />
    {#each narrative.shown as group, index (group.key)}
      {@const title = group.is_rest ? IepWeekNarrativeText.REST_NAME : `${IepWeekNarrativeText.GROUP_NAME} ${index + 1}`}
      <article class="group" aria-label={title}>
        <header class="gh">
          <h3>{title}</h3>
          {#if !group.is_rest && narrative.canRemoveGroup}<Button label={IepWeekNarrativeText.REMOVE_GROUP} size={ButtonSize.COMPACT} onclick={() => narrative.removeGroup(group.key)} />{/if}
        </header>
        {#if group.is_rest}
          <p class="note">{narrative.restCount()} {IepWeekNarrativeText.STUDENTS}</p>
        {:else}
          <MultiSelect id="week-narrative-{group.key}-students" label={IepWeekNarrativeText.STUDENTS} placeholder={IepWeekNarrativeText.PICK} manyLabel={IepWeekNarrativeText.STUDENTS} options={narrative.options(group.key)} values={group.student_ids} onchange={(values) => narrative.setStudents(group.key, values)} />
        {/if}
        {#snippet last_outcome()}{#if previous}<Button label={isLast(group.key, "outcome") ? IepWeekNarrativeText.LAST_WEEK_HIDE : IepWeekNarrativeText.LAST_WEEK} ariaLabel="{isLast(group.key, "outcome") ? `${IepWeekNarrativeText.LAST_WEEK_HIDE}:` : IepWeekNarrativeText.LAST_WEEK_OF} {IepWeekNarrativeText.OUTCOME}" expanded={isLast(group.key, "outcome")} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => toggleLast(group.key, "outcome")} />{/if}{/snippet}
        {#snippet below_outcome()}{#if previous && isLast(group.key, "outcome")}<IepWeekLastField rows={narrative.previous?.rows ?? []} status={narrative.previous?.status ?? LoadStatus.LOADING} field="outcome" label={IepWeekNarrativeText.OUTCOME} groupKey={group.key} />{/if}{/snippet}
        <Textarea id="week-narrative-{group.key}-outcome" label={IepWeekNarrativeText.OUTCOME} value={group.response_outcome} maxlength={LIMITS.IEP_EVIDENCE_OUTCOME_MAX} oninput={(value) => narrative.set(group.key, "response_outcome", value)} action={last_outcome} />
        {@render below_outcome()}
        {#snippet last_strengths()}{#if previous}<Button label={isLast(group.key, "strengths") ? IepWeekNarrativeText.LAST_WEEK_HIDE : IepWeekNarrativeText.LAST_WEEK} ariaLabel="{isLast(group.key, "strengths") ? `${IepWeekNarrativeText.LAST_WEEK_HIDE}:` : IepWeekNarrativeText.LAST_WEEK_OF} {IepWeekNarrativeText.STRENGTHS}" expanded={isLast(group.key, "strengths")} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => toggleLast(group.key, "strengths")} />{/if}{/snippet}
        {#snippet below_strengths()}{#if previous && isLast(group.key, "strengths")}<IepWeekLastField rows={narrative.previous?.rows ?? []} status={narrative.previous?.status ?? LoadStatus.LOADING} field="strengths" label={IepWeekNarrativeText.STRENGTHS} groupKey={group.key} />{/if}{/snippet}
        <Textarea id="week-narrative-{group.key}-strengths" label={IepWeekNarrativeText.STRENGTHS} value={group.strengths} maxlength={LIMITS.IEP_EVIDENCE_TEXT_MAX} oninput={(value) => narrative.set(group.key, "strengths", value)} action={last_strengths} />
        {@render below_strengths()}
        {#snippet last_challenges()}{#if previous}<Button label={isLast(group.key, "challenges") ? IepWeekNarrativeText.LAST_WEEK_HIDE : IepWeekNarrativeText.LAST_WEEK} ariaLabel="{isLast(group.key, "challenges") ? `${IepWeekNarrativeText.LAST_WEEK_HIDE}:` : IepWeekNarrativeText.LAST_WEEK_OF} {IepWeekNarrativeText.CHALLENGES}" expanded={isLast(group.key, "challenges")} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => toggleLast(group.key, "challenges")} />{/if}{/snippet}
        {#snippet below_challenges()}{#if previous && isLast(group.key, "challenges")}<IepWeekLastField rows={narrative.previous?.rows ?? []} status={narrative.previous?.status ?? LoadStatus.LOADING} field="challenges" label={IepWeekNarrativeText.CHALLENGES} groupKey={group.key} />{/if}{/snippet}
        <Textarea id="week-narrative-{group.key}-challenges" label={IepWeekNarrativeText.CHALLENGES} value={group.challenges} maxlength={LIMITS.IEP_EVIDENCE_TEXT_MAX} oninput={(value) => narrative.set(group.key, "challenges", value)} action={last_challenges} />
        {@render below_challenges()}
        {#snippet last_note()}{#if previous}<Button label={isLast(group.key, "note") ? IepWeekNarrativeText.LAST_WEEK_HIDE : IepWeekNarrativeText.LAST_WEEK} ariaLabel="{isLast(group.key, "note") ? `${IepWeekNarrativeText.LAST_WEEK_HIDE}:` : IepWeekNarrativeText.LAST_WEEK_OF} {IepWeekNarrativeText.SPECIAL_NOTE}" expanded={isLast(group.key, "note")} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => toggleLast(group.key, "note")} />{/if}{/snippet}
        {#snippet below_note()}{#if previous && isLast(group.key, "note")}<IepWeekLastField rows={narrative.previous?.rows ?? []} status={narrative.previous?.status ?? LoadStatus.LOADING} field="note" label={IepWeekNarrativeText.SPECIAL_NOTE} groupKey={group.key} />{/if}{/snippet}
        <Textarea id="week-narrative-{group.key}-note" label={IepWeekNarrativeText.SPECIAL_NOTE} value={group.special_note ?? ""} maxlength={LIMITS.IEP_EVIDENCE_TEXT_MAX} oninput={(value) => narrative.set(group.key, "special_note", value)} action={last_note} />
        {@render below_note()}
        {#snippet last_home()}{#if previous}<Button label={isLast(group.key, "home") ? IepWeekNarrativeText.LAST_WEEK_HIDE : IepWeekNarrativeText.LAST_WEEK} ariaLabel="{isLast(group.key, "home") ? `${IepWeekNarrativeText.LAST_WEEK_HIDE}:` : IepWeekNarrativeText.LAST_WEEK_OF} {IepWeekNarrativeText.HOME_POINTS}" expanded={isLast(group.key, "home")} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => toggleLast(group.key, "home")} />{/if}{/snippet}
        {#snippet below_home()}{#if previous && isLast(group.key, "home")}<IepWeekLastField rows={narrative.previous?.rows ?? []} status={narrative.previous?.status ?? LoadStatus.LOADING} field="home" label={IepWeekNarrativeText.HOME_POINTS} groupKey={group.key} />{/if}{/snippet}
        <PointsInput id="week-narrative-{group.key}-home" label={IepWeekNarrativeText.HOME_POINTS} points={group.home_school_points} pointMax={LIMITS.IEP_HOME_POINT_MAX} onchange={(points) => narrative.setPoints(group.key, points)} action={last_home} />
        {@render below_home()}
        {#if narrative.data?.is_last_week}
          <Textarea id="week-narrative-{group.key}-observation" label={IepWeekNarrativeText.OBSERVATION} value={group.observation} maxlength={LIMITS.IEP_NARRATIVE_MAX} oninput={(value) => narrative.set(group.key, "observation", value)} />
          <PointsInput id="week-narrative-{group.key}-recommendations" label={IepWeekNarrativeText.RECOMMENDATIONS} points={group.recommendations} pointMax={LIMITS.IEP_RECOMMENDATION_MAX} max={LIMITS.IEP_RECOMMENDATIONS_MAX} onchange={(points) => narrative.setRecommendations(group.key, points)} />
        {/if}
      </article>
    {/each}
    {#each narrative.problems as problem (problem)}<p class="problem" role="alert">{problem}</p>{/each}
    {#if narrative.refusal}<p class="problem" role="alert">{narrative.refusal}</p>{/if}
    {#if narrative.saved}<p class="saved" role="status">{IepWeekNarrativeText.SAVED}</p>{/if}
    <div class="save">
      {#if narrative.savedRows.length > 0}<Button label={IepWeekNarrativeText.CANCEL} variant={ButtonVariant.OUTLINE} onclick={() => narrative.cancel()} />{/if}
      <Button label={IepWeekNarrativeText.SAVE} disabled={!narrative.canSave} loading={narrative.saving} onclick={() => void narrative.save()} />
    </div>
  {/if}
</section>
{#if !reading && narrative.status === LoadStatus.OK && narrative.data && narrative.data.students.length > 0}
  <IepWeekPhotos {week} students={narrative.data.students} onchange={onphotos} />
{/if}

<style lang="scss">
  .narrative {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .controls {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .head,
  .gh {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  // Without the heading, what is left stays at the right; the heading alone stays at the left.
  .head.bare > :global(:only-child) {
    margin-inline-start: auto;
  }

  h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  h3 {
    margin: 0;
    font-size: var(--text-base);
  }

  .note,
  .saved {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .save {
    display: flex;
    gap: var(--space-2);
    justify-content: flex-end;
  }
</style>
