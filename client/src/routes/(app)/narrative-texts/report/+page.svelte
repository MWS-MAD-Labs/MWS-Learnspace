<script lang="ts">
  import { GraduationCap, User, Users } from "@lucide/svelte";
  import type { Component } from "svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { ActionBar, ActionsMenu, Button, Card, ErrorState, InlineLoader, SegmentedControl, Select, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepTokenGroupText } from "#lib/constants/copy.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";
  import { type NarrativeToken } from "#lib/utils/iep-narrative-tokens.ts";
  import { LEVEL_TEXT_TITLE, LevelTextText, REPORT_TEXT_FIELD_LABEL, REPORT_TEXT_KIND_LABEL, ReportTextKind, type ReportTextField } from "#lib/constants/class-report.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassReportTextState, REPORT_LEVELS_OF_TEXT } from "#lib/stores/class-report-texts.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  // The text a teacher keeps for each level, used for all their students. Only a teacher who writes the class reports has them.
  const allowed = $derived(session.user?.permissions.includes(Permission.REPORT_WRITE) ?? false);
  const texts = new ClassReportTextState();
  const GROUP_ICON: Record<IepTokenGroupText, Component> = { [IepTokenGroupText.STUDENT]: User, [IepTokenGroupText.SCHOOL]: GraduationCap, [IepTokenGroupText.FAMILY]: Users };
  const put = (field: ReportTextField, level: number, token: NarrativeToken) => texts.setDraft(field, level, `${texts.draft(field, level)}${token}`);
  const kinds = Object.values(ReportTextKind).map((value) => ({ value, label: REPORT_TEXT_KIND_LABEL[value] }));
  const subjectOptions = $derived([{ value: "", label: LevelTextText.ALL_SUBJECTS }, ...texts.subjects.map((subject) => ({ value: subject.id, label: subject.name }))]);
  const gradeOptions = $derived([{ value: "", label: LevelTextText.ALL_GRADES }, ...texts.gradesOfSubject.map((grade) => ({ value: grade.id, label: grade.name }))]);
  const levelsOf = (leveled: boolean) => (leveled ? REPORT_LEVELS_OF_TEXT : ([0] as const));

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) void texts.load();
  });
</script>

{#if allowed}
  <section class="page">
    <Card>
      <section class="info" aria-labelledby="level-tokens-title">
        <h2 id="level-tokens-title">{LevelTextText.TOKENS_TITLE}</h2>
        <table class="legend">
          <thead><tr><th scope="col">{LevelTextText.TOKEN_COLUMN}</th><th scope="col">{LevelTextText.MEANING_COLUMN}</th></tr></thead>
          <tbody>
            {#each CLASS_TOKEN_GROUPS as group (group.title)}
              <tr class="group"><th scope="rowgroup" colspan="2">{group.title}</th></tr>
              {#each group.tokens as item (item.token)}
                <tr><td><code>{item.token}</code></td><td>{item.label}</td></tr>
              {/each}
            {/each}
          </tbody>
        </table>
      </section>
    </Card>
    {#if texts.status === LoadStatus.LOADING}
      <InlineLoader label={LevelTextText.LOADING} />
    {:else if texts.status !== LoadStatus.OK}
      <ErrorState title={LevelTextText.FAILED} onretry={() => texts.load()} />
    {:else}
      <div class="pick">
        <SegmentedControl id="text-kind" legend={LevelTextText.KIND} options={kinds} value={texts.kind} onchange={(value) => void texts.pickKind(value)} />
        <Select id="text-subject" label={LevelTextText.SUBJECT} hideLabel options={subjectOptions} value={texts.subjectId ?? ""} onchange={(value) => void texts.pickSubject(value === "" ? null : value)} />
        <Select id="text-grade" label={LevelTextText.GRADE} hideLabel disabled={texts.subjectId === null} options={gradeOptions} value={texts.gradeId ?? ""} onchange={(value) => void texts.pickGrade(value === "" ? null : value)} />
      </div>
      {#each texts.parts as part (part.field)}
        {#each levelsOf(part.leveled) as level (level)}
          {@const id = `${part.field}-${String(level)}`}
          {@const general = texts.general(part.field, level)}
          <Card>
            <section class="level" aria-labelledby="level-text-{id}">
              <header class="head">
                <h2 id="level-text-{id}">{REPORT_TEXT_FIELD_LABEL[part.field]}</h2>
                {#if part.leveled}<span class="level-name">{LEVEL_TEXT_TITLE[level]}</span>{/if}
              </header>
              <Textarea id="level-text-input-{id}" label={LevelTextText.TEXT_LABEL} rows={part.leveled ? 5 : 4} maxlength={texts.maxText} value={texts.draft(part.field, level)} oninput={(value) => texts.setDraft(part.field, level, value)} />
              {#if general && texts.of(part.field, level) === undefined}<p class="muted"><strong>{general.label}</strong> {general.text}</p>{/if}
              <div class="tokens" role="group" aria-label={LevelTextText.TOKENS}>
                {#each CLASS_TOKEN_GROUPS as group (group.title)}
                  <ActionsMenu id="tokens-{id}-{group.title}" label="{LevelTextText.TOKENS}: {group.title}" icon={GROUP_ICON[group.title]} items={group.tokens.map((item) => ({ label: item.label, action: () => put(part.field, level, item.token) }))} />
                {/each}
              </div>
              <div class="actions">
                <Button label={LevelTextText.CLEAR} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} disabled={!texts.canClear(part.field, level)} onclick={() => texts.clear(part.field, level)} />
              </div>
            </section>
          </Card>
        {/each}
      {/each}
      {#if texts.dirty}
        <ActionBar label={LevelTextText.UNSAVED} cancelLabel={LevelTextText.CANCEL} saveLabel={LevelTextText.SAVE} form="class-report-texts" saving={texts.saving} disabled={!texts.canSaveAll} oncancel={() => texts.discard()} onsave={() => void texts.saveAll()}>
          {texts.dirtyCards.length} {texts.dirtyCards.length === 1 ? LevelTextText.TEXT_ONE : LevelTextText.TEXT_MANY}
        </ActionBar>
      {/if}
    {/if}
  </section>
{/if}

<style lang="scss">
  .page,
  .level,
  .info {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .level-name {
    padding: 0 var(--space-2);
    border-radius: var(--radius-pill, 999px);
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  h2 {
    font-size: var(--text-md);
    font-weight: 600;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .legend {
    border-collapse: collapse;
    font-size: var(--text-sm);
  }

  .legend th,
  .legend td {
    padding: var(--space-1) var(--space-3);
    text-align: left;
    vertical-align: top;
  }

  .legend .group th {
    padding-top: var(--space-3);
    color: var(--color-text-muted);
  }

  code {
    color: var(--color-primary);
  }

  .pick {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    align-items: flex-end;
  }

  .tokens {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
