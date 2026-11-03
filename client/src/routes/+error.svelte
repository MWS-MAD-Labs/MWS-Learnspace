<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Button, StatusScreen } from "#lib/components/ui/index.ts";
  import { ButtonLabel } from "#lib/constants/copy.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { errorPageText } from "#lib/utils/error-page.ts";

  const text = $derived(errorPageText(page.status));
</script>

<StatusScreen eyebrow={String(page.status)} title={text.title} message={text.message}>
  {#snippet action()}
    <Button label={ButtonLabel.BACK_HOME} onclick={() => goto(Route.HOME)} />
  {/snippet}
</StatusScreen>
