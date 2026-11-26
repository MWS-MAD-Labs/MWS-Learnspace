<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Button, Card, ErrorState, InlineLoader, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepNarrativeText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepNarrativeTemplateState, NARRATIVE_SCORES } from "#lib/stores/iep-narrative-templates.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { scoreChoiceLabel } from "#lib/utils/iep-evidence.ts";
  import { NarrativeToken } from "#lib/utils/iep-narrative.ts";

  const TOKEN_BUTTONS = [
    { token: NarrativeToken.STUDENT_NAME, label: IepNarrativeText.TOKEN_NAME },
    { token: NarrativeToken.FIRST_NAME, label: IepNarrativeText.TOKEN_FIRST_NAME },
    { token: NarrativeToken.CLASS, label: IepNarrativeText.TOKEN_CLASS },
    { token: NarrativeToken.PERIOD, label: IepNarrativeText.TOKEN_PERIOD },
    { token: NarrativeToken.TEACHER, label: IepNarrativeText.TOKEN_TEACHER },
  ];

  // The text an SE teacher keeps for each score, used for all their students. Only a teacher who writes the IEP has them.
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_WRITE) ?? false);
  const state = new IepNarrativeTemplateState();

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
    {#if state.status === LoadStatus.LOADING}
      <InlineLoader label={IepNarrativeText.LOADING} />
    {:else if state.status !== LoadStatus.OK}
      <ErrorState title={IepNarrativeText.FAILED} onretry={() => state.load()} />
    {:else}
      {#each NARRATIVE_SCORES as score (score)}
        <Card>
          <form
            class="score"
            aria-labelledby="narrative-score-{score}"
            onsubmit={(event) => {
              event.preventDefault();
              void state.save(score);
            }}
          >
            <h2 id="narrative-score-{score}">{scoreChoiceLabel(String(score))}</h2>
            <Textarea id="narrative-text-{score}" label={IepNarrativeText.TEXT_LABEL} rows={5} maxlength={state.maxText} value={state.draft(score)} oninput={(value) => state.setDraft(score, value)} />
            <div class="tokens" role="group" aria-label={IepNarrativeText.TOKENS}>
              {#each TOKEN_BUTTONS as token (token.token)}
                <Button label={token.label} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => state.setDraft(score, `${state.draft(score)}${token.token}`)} />
              {/each}
            </div>
            <div class="actions">
              <Button label={IepNarrativeText.CLEAR} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} disabled={!state.canClear(score)} onclick={() => state.clear(score)} />
              <Button label={IepNarrativeText.SAVE} type={ButtonType.SUBMIT} size={ButtonSize.COMPACT} loading={state.saving === score} disabled={!state.canSave(score)} />
            </div>
          </form>
        </Card>
      {/each}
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
