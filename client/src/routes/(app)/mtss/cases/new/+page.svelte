<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import MtssCaseForm from "#lib/components/mtss/MtssCaseForm.svelte";
  import { IconLink, PageHeader } from "#lib/components/ui/index.ts";
  import { MtssText } from "#lib/constants/copy.ts";
  import { Route, mtssCaseRoute } from "#lib/constants/routes.ts";
  import { MtssCaseFormState } from "#lib/stores/mtss-case-form.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canOpenCase } from "#lib/utils/mtss.ts";

  const allowed = $derived(canOpenCase(session.user?.permissions ?? []));
  const intake = new MtssCaseFormState();

  // Only those who open cases have a form here; anyone else goes back to the list.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.MTSS, { replaceState: true });
  });

  onMount(() => {
    if (allowed) void intake.searchStudents();
  });

  async function submit() {
    const id = await intake.submit();
    if (id) await goto(mtssCaseRoute(id));
  }
</script>

{#if allowed}
  <section class="page">
    <PageHeader title={MtssText.NEW_CASE_TITLE}>
      {#snippet eyebrow()}
        <IconLink href={Route.MTSS} label={MtssText.BACK_TO_CASES} icon={ArrowLeft} />
      {/snippet}
    </PageHeader>
    <MtssCaseForm {intake} oncancel={() => goto(Route.MTSS)} onsubmit={submit} />
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
