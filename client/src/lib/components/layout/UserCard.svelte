<script lang="ts">
  import { Avatar } from "#lib/components/ui/index.ts";
  import { initials, roleLabel } from "#lib/utils/navigation.ts";

  type Props = { email: string; fullName?: string | null; role: string; collapsed?: boolean };

  let { email, fullName = null, role, collapsed = false }: Props = $props();

  const name = $derived(fullName ?? email);
  const roleText = $derived(roleLabel(role));
</script>

<div class="user-card" class:collapsed title={collapsed ? `${name}, ${roleText}` : undefined}>
  <Avatar text={initials(name)} person />
  {#if !collapsed}
    <div class="details">
      <p class="name">{name}</p>
      <p class="role">{roleText}</p>
    </div>
  {/if}
</div>

<style lang="scss">
  .user-card {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: var(--space-1) var(--space-2);

    &.collapsed {
      justify-content: center;
      padding-right: 0;
      padding-left: 0;
    }
  }

  .details {
    min-width: 0;
    line-height: 1.3;
  }

  .name {
    overflow: hidden;
    font-size: var(--text-sm);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .role {
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
