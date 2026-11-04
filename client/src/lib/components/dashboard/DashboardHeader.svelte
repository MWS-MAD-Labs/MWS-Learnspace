<script lang="ts">
  import { onMount } from "svelte";
  import { RoleBadge } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { DashboardText } from "#lib/constants/copy.ts";
  import { displayName, displayRole, roleTone } from "#lib/utils/user.ts";
  import type { Me } from "#lib/validation/auth.ts";

  let { user }: { user: Me } = $props();
  let now = $state(new Date());

  onMount(() => {
    const timer = window.setInterval(() => (now = new Date()), 1000);
    return () => window.clearInterval(timer);
  });

  const time = $derived(new Intl.DateTimeFormat("en-GB", { timeZone: SCHOOL_TIME_ZONE, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now));
  const date = $derived(new Intl.DateTimeFormat("en-GB", { timeZone: SCHOOL_TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now));
</script>

<header class="dashboard-header">
  <div class="welcome">
    <p class="greeting">{DashboardText.GREETING}, {displayName(user)}</p>
  </div>
  <div class="header-side">
    <RoleBadge label={displayRole(user.role)} tone={roleTone(user.permissions)} />
    <p class="datetime"><span>{date}</span><time datetime={now.toISOString()}>{time}</time></p>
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
  }

  .header-side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--space-2);
  }

  .datetime {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  time {
    font-family: var(--font-heading);
    color: var(--color-text);
    font-size: var(--text-md);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  @include mobile {
    .dashboard-header {
      flex-direction: column;
    }

    .header-side {
      width: 100%;
      align-items: flex-start;
    }

    .datetime {
      flex-wrap: wrap;
    }
  }
</style>
