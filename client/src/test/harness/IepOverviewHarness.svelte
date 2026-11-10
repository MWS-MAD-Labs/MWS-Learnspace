<script lang="ts">
  import Layout from "../../routes/(app)/iep/students/[id]/+layout.svelte";
  import Overview from "../../routes/(app)/iep/students/[id]/+page.svelte";
</script>

<!-- The overview of a student inside its layout, as the router puts them together. -->
<Layout>
  {#snippet children()}
    <Overview />
  {/snippet}
</Layout>
