<script lang="ts">
  import { Button, Checkbox, Dialog, EmptyState } from "#lib/components/ui/index.ts";
  import { ButtonLabel, HolidayText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { HolidayAdminState } from "#lib/stores/holiday-admin.svelte.ts";

  let { admin }: { admin: HolidayAdminState } = $props();
</script>

<Dialog id="common-holidays" title={HolidayText.COMMON_TITLE} open={admin.commonOpen} onclose={() => admin.closeCommon()}>
  {#if admin.commonItems.length === 0}
    <EmptyState title={HolidayText.COMMON_EMPTY} />
  {:else}
    <div class="list">
      {#each admin.commonItems as holiday (holiday.id)}
        <div class="item">
          <Checkbox
            id="common-holiday-{holiday.date}"
            label="{holiday.name}, {holiday.dateLabel}"
            checked={admin.isCommonSelected(holiday.id)}
            disabled={admin.commonSaving}
            onchange={(checked) => admin.toggleCommon(holiday.id, checked)}
          />
          <span>{holiday.name}</span>
          <time datetime={holiday.date}>{holiday.dateLabel}</time>
        </div>
      {/each}
    </div>
    {#if admin.commonRefusal}<p class="refusal" role="alert">{admin.commonRefusal}</p>{/if}
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} disabled={admin.commonSaving} onclick={() => admin.closeCommon()} />
    {#if admin.commonItems.length > 0}
      <Button label={HolidayText.COMMON_CONFIRM} loading={admin.commonSaving} disabled={!admin.commonCanSave} onclick={() => admin.saveCommon()} />
    {/if}
  {/snippet}
</Dialog>

<style lang="scss">
  .list {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  .item {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
    cursor: pointer;

    &:first-child {
      border-top: none;
    }
  }

  time {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  @include mobile {
    .item {
      grid-template-columns: auto 1fr;
    }

    time {
      grid-column: 2;
    }
  }
</style>
