<script lang="ts">
  import { Avatar } from "#lib/components/ui/index.ts";
  import { initials } from "#lib/utils/navigation.ts";

  let { email, role }: { email: string; role: string } = $props();
</script>

<div class="user-card">
  <Avatar text={initials(email)} />
  <div class="details">
    <p class="email">{email}</p>
    <p class="role">{role}</p>
  </div>
</div>

<style lang="scss">
  .user-card {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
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

  .role {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
