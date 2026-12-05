<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Badge, Button, Card, ErrorState, InlineLoader, TextInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepCatalogKindLabel, IepCatalogText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepCatalogState } from "#lib/stores/iep-catalog.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  // The lists the IEP of a semester chooses from: only the coordinator keeps them.
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_MANAGE) ?? false);
  const state = new IepCatalogState();

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) state.load();
  });
</script>

{#if allowed}
  <section class="page">
    <h1>{IepCatalogText.TITLE}</h1>
    <p class="muted">{IepCatalogText.INTRO}</p>
    {#if state.status === LoadStatus.LOADING}
      <InlineLoader label={IepCatalogText.LOADING} />
    {:else if state.status !== LoadStatus.OK}
      <ErrorState title={IepCatalogText.FAILED} onretry={() => state.load()} />
    {:else}
      {#each state.kinds as kind (kind)}
        <Card>
          <section class="list" aria-labelledby="catalog-{kind}">
            <h2 id="catalog-{kind}">{IepCatalogKindLabel[kind]}</h2>
            {#if state.fromCentral(kind)}<p class="muted">{IepCatalogText.IN_CENTRAL}</p>{/if}
            {#if state.of(kind).length === 0}<p class="muted">{IepCatalogText.EMPTY}</p>{/if}
            <ul class="items">
              {#each state.of(kind) as item (item.id)}
                <li class="item">
                  {#if state.renaming === item.id}
                    <form
                      class="edit"
                      onsubmit={(event) => {
                        event.preventDefault();
                        state.rename(item);
                      }}
                    >
                      <TextInput id="catalog-rename-{item.id}" label={IepCatalogText.ITEM} hideLabel maxlength={state.maxLabel} showCount bind:value={state.renamed} />
                      <Button label={IepCatalogText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.cancelRename()} />
                      <Button label={IepCatalogText.SAVE} type={ButtonType.SUBMIT} loading={state.saving} disabled={!state.canRename(item)} />
                    </form>
                  {:else}
                    <span class="label" class:off={!item.is_active}>{item.label}</span>
                    {#if !item.is_active}<Badge label={IepCatalogText.OFF} dot={false} />{/if}
                    {#if !item.from_central}
                      <span class="tools">
                        <Button label={IepCatalogText.RENAME} variant={ButtonVariant.GHOST} onclick={() => state.startRename(item)} />
                        <Button label={item.is_active ? IepCatalogText.TURN_OFF : IepCatalogText.TURN_ON} variant={ButtonVariant.GHOST} disabled={state.saving} onclick={() => state.toggle(item)} />
                      </span>
                    {/if}
                  {/if}
                </li>
              {/each}
            </ul>
            {#if state.fromCentral(kind)}
              <!-- Kept in Central: nothing to add here. -->
            {:else if state.adding === kind}
              <form
                class="edit"
                onsubmit={(event) => {
                  event.preventDefault();
                  state.add();
                }}
              >
                <TextInput id="catalog-new-{kind}" label={IepCatalogText.NEW_LABEL} maxlength={state.maxLabel} showCount bind:value={state.newLabel} />
                <Button label={IepCatalogText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.cancelAdd()} />
                <Button label={IepCatalogText.ADD} type={ButtonType.SUBMIT} loading={state.saving} disabled={!state.canAdd} />
              </form>
            {:else}
              <span class="add"><Button label={IepCatalogText.ADD} variant={ButtonVariant.OUTLINE} onclick={() => state.startAdd(kind)} /></span>
            {/if}
          </section>
        </Card>
      {/each}
    {/if}
  </section>
{/if}

<style lang="scss">
  .page,
  .list {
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

  .items {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) 0;
    border-top: 1px solid var(--color-border-subtle);
    font-size: var(--text-sm);

    &:first-child {
      border-top: 0;
    }
  }

  .label {
    flex: 1 1 18rem;
    overflow-wrap: anywhere;
  }

  .label.off {
    color: var(--color-text-muted);
  }

  .tools,
  .edit {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-2);
  }

  .edit {
    flex: 1 1 100%;
  }

  .add {
    align-self: flex-start;
  }
</style>
