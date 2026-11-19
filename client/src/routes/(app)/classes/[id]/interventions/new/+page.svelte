<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import InterventionWizard from "#lib/components/mtss/InterventionWizard.svelte";
  import { Permission } from "#lib/constants/permissions.ts";
  import { classInterventionsRoute, classRoute } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const classId = $derived(page.params.id ?? "");
  const intake = $derived(new MtssInterventionFormState(classId));
  const allowed = $derived(session.user?.permissions.includes(Permission.MTSS_READ) ?? false);

  // Someone who may not read MTSS has no such form: this address goes back to the students.
  $effect(() => {
    if (session.user && !allowed) void goto(classRoute(classId), { replaceState: true });
  });

  $effect(() => {
    const current = intake;
    if (!allowed) return;
    untrack(() => void current.load(page.url.searchParams.get("student") ?? ""));
  });

  async function start() {
    if (await intake.submit()) await goto(classInterventionsRoute(classId));
  }
</script>

{#if allowed}
  <InterventionWizard {intake} today={schoolToday()} oncancel={() => goto(classInterventionsRoute(classId))} onsubmit={start} />
{/if}
