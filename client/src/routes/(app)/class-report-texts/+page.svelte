<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Button, Card, ErrorState, InlineLoader, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { LEVEL_TEXT_TITLE, LevelTextText } from "#lib/constants/class-report.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassReportTextState, REPORT_LEVELS_OF_TEXT } from "#lib/stores/class-report-texts.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  // The text a teacher keeps for each level, used for all their students. Only a teacher who writes the class reports has them.
  const allowed = $derived(session.user?.permissions.includes(Permission.REPORT_WRITE) ?? false);
  const texts = new ClassReportTextState();

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) void texts.load();
  });
</script>

{#if allowed}
  <section class="page">
    <h1>{LevelTextText.TITLE}</h1>
    <p class="muted">{LevelTextText.INTRO}</p>
    {#if texts.status === LoadStatus.LOADING}
      <InlineLoader label={LevelTextText.LOADING} />
    {:else if texts.status !== LoadStatus.OK}
      <ErrorState title={LevelTextText.FAILED} onretry={() => texts.load()} />
    {:else}
      {#each REPORT_LEVELS_OF_TEXT as level (level)}
        <Card>
          <form
            class="level"
            aria-labelledby="level-text-{level}"
            onsubmit={(event) => {
              event.preventDefault();
              void texts.save(level);
            }}
          >
            <h2 id="level-text-{level}">{LEVEL_TEXT_TITLE[level]}</h2>
            <Textarea id="level-text-input-{level}" label={LevelTextText.TEXT_LABEL} rows={5} maxlength={texts.maxText} value={texts.draft(level)} oninput={(value) => texts.setDraft(level, value)} />
            <div class="actions">
              <Button label={LevelTextText.CLEAR} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} disabled={!texts.canClear(level)} onclick={() => texts.clear(level)} />
              <Button label={LevelTextText.SAVE} type={ButtonType.SUBMIT} size={ButtonSize.COMPACT} loading={texts.saving === level} disabled={!texts.canSave(level)} />
            </div>
          </form>
        </Card>
      {/each}
    {/if}
  </section>
{/if}

<style lang="scss">
  .page,
  .level {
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

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
