<script lang="ts">
  import { Avatar, RoleBadge } from "#lib/components/ui/index.ts";
  import { initials } from "#lib/utils/navigation.ts";
  import { displayRole, roleTone } from "#lib/utils/user.ts";

  let { email, role, fullName = null }: { email: string; role: string; fullName?: string | null } = $props();
</script>

<div class="user-card">
  <Avatar text={initials(fullName ?? email)} />
  <div class="details">
    <p class="email">{fullName ?? email}</p>
    {#if fullName}<p class="secondary">{email}</p>{/if}
    <RoleBadge label={displayRole(role)} tone={roleTone(role)} />
  </div>
</div>

<style lang="scss">
  .user-card {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 2.5rem;
    padding: var(--space-1) var(--space-3);
  }

  .details {
    min-width: 0;
  }

  .email {
    overflow: hidden;
    font-size: var(--text-sm);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .secondary {
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

</style>
