<script lang="ts">
  import GuardianShell from "#lib/components/guardian/GuardianShell.svelte";
  import SignInPage from "../../routes/guardian/sign-in/+page.svelte";
</script>

<!-- The sign-in page as the layout shows it before anyone is signed in. -->
<GuardianShell>
  <SignInPage />
</GuardianShell>
