<script lang="ts">
  import { GraduationCap, User, Users } from "@lucide/svelte";
  import type { Component } from "svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { ActionBar, ActionsMenu, Button, Card, ErrorState, InlineLoader, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepNarrativeText, IepTokenGroupText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepNarrativeTemplateState, NARRATIVE_SCORES } from "#lib/stores/iep-narrative-templates.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { scoreChoiceLabel } from "#lib/utils/iep-evidence.ts";
  import { NARRATIVE_TOKEN_GROUPS, SUBJECT_TEACHER_EXAMPLE, type NarrativeToken } from "#lib/utils/iep-narrative-tokens.ts";


  // The text an SE teacher keeps for each score, used for all their students. Only a teacher who writes the IEP has them.
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_WRITE) ?? false);
  const state = new IepNarrativeTemplateState();
  const GROUP_ICON: Record<IepTokenGroupText, Component> = { [IepTokenGroupText.STUDENT]: User, [IepTokenGroupText.SCHOOL]: GraduationCap, [IepTokenGroupText.FAMILY]: Users };
  const put = (score: number, token: NarrativeToken) => state.setDraft(score, `${state.draft(score)}${token}`);

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) void state.load();
  });
</script>

{#if allowed}
  <section class="page">
    <h1>{IepNarrativeText.TITLE}</h1>
    <p class="muted">{IepNarrativeText.INTRO}</p>
    <Card>
      <section class="info" aria-labelledby="narrative-tokens-title">
        <h2 id="narrative-tokens-title">{IepNarrativeText.TOKENS_TITLE}</h2>
        <p class="muted">{IepNarrativeText.TOKENS_INFO}</p>
        <table class="legend">
          <thead><tr><th scope="col">{IepNarrativeText.TOKEN_COLUMN}</th><th scope="col">{IepNarrativeText.MEANING_COLUMN}</th></tr></thead>
          <tbody>
            {#each NARRATIVE_TOKEN_GROUPS as group (group.title)}
              <tr class="group"><th scope="rowgroup" colspan="2">{group.title}</th></tr>
              {#each group.tokens as item (item.token)}
                <tr><td><code>{item.token}</code></td><td>{item.label}</td></tr>
              {/each}
            {/each}
          </tbody>
        </table>
        <p class="muted">{IepNarrativeText.SUBJECT_INFO.replace("{subject_teacher:Math}", SUBJECT_TEACHER_EXAMPLE)}</p>
      </section>
    </Card>
    {#if state.status === LoadStatus.LOADING}
      <InlineLoader label={IepNarrativeText.LOADING} />
    {:else if state.status !== LoadStatus.OK}
      <ErrorState title={IepNarrativeText.FAILED} onretry={() => state.load()} />
    {:else}
      {#each NARRATIVE_SCORES as score (score)}
        <Card>
          <section class="score" aria-labelledby="narrative-score-{score}">
            <h2 id="narrative-score-{score}">{scoreChoiceLabel(String(score))}</h2>
            <Textarea id="narrative-text-{score}" label={IepNarrativeText.TEXT_LABEL} rows={5} maxlength={state.maxText} value={state.draft(score)} oninput={(value) => state.setDraft(score, value)} />
            <div class="tokens" role="group" aria-label={IepNarrativeText.TOKENS}>
              {#each NARRATIVE_TOKEN_GROUPS as group (group.title)}
                <ActionsMenu
                  id="tokens-{score}-{group.title}"
                  label="{IepNarrativeText.TOKENS}: {group.title}"
                  icon={GROUP_ICON[group.title]}
                  items={group.tokens.map((item) => ({ label: item.label, action: () => put(score, item.token) }))}
                />
              {/each}
            </div>
            <div class="actions">
              <Button label={IepNarrativeText.CLEAR} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} disabled={!state.canClear(score)} onclick={() => state.clear(score)} />
            </div>
          </section>
        </Card>
      {/each}
      {#if state.dirty}
        <ActionBar label={IepNarrativeText.UNSAVED} cancelLabel={IepNarrativeText.CANCEL} saveLabel={IepNarrativeText.SAVE} form="iep-narratives" saving={state.saving} disabled={!state.canSaveAll} oncancel={() => state.discard()} onsave={() => void state.saveAll()}>
          {state.dirtyScores.length} {state.dirtyScores.length === 1 ? IepNarrativeText.TEXT_ONE : IepNarrativeText.TEXT_MANY}
        </ActionBar>
      {/if}
    {/if}
  </section>
{/if}

<style lang="scss">
  .page,
  .score {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h1,
  h2 {
    margin: 0;
  }

  h1 {
    font-size: var(--text-lg);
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

  .info {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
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
