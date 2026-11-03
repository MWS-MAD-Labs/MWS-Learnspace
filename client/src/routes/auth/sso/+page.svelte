<script lang="ts">
  import { page } from "$app/state";
  import { FullPageLoader } from "#lib/components/ui/index.ts";
  import { AuthText } from "#lib/constants/copy.ts";
  import { enterApp } from "#lib/utils/sso.ts";

  $effect(() => {
    enterApp(page.url);
  });
</script>

<FullPageLoader label={AuthText.SIGNING_IN} />
