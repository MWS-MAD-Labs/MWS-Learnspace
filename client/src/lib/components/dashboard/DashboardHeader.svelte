<script lang="ts">
  import ClockPanel from "#lib/components/dashboard/ClockPanel.svelte";
  import { RoleBadge } from "#lib/components/ui/index.ts";
  import { DashboardText } from "#lib/constants/copy.ts";
  import { displayName, displayRole, roleTone } from "#lib/utils/user.ts";
  import type { Me } from "#lib/validation/auth.ts";

  let { user }: { user: Me } = $props();
</script>

<header class="dashboard-header">
  <div class="welcome">
    <p class="greeting">{DashboardText.GREETING}, {displayName(user)}</p>
  </div>
  <div class="header-side">
    <RoleBadge label={displayRole(user.role)} tone={roleTone(user.permissions)} />
    <ClockPanel />
  </div>
</header>

<style lang="scss">
  .dashboard-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .greeting {
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .welcome {
    min-width: 0;
    max-width: min(44rem, 70%);
  }

  .header-side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--space-3);
  }

  @include mobile {
    .dashboard-header {
      flex-direction: column;
    }

    .welcome {
      max-width: 100%;
    }

    .header-side {
      width: 100%;
      align-items: flex-start;
    }
  }
</style>
