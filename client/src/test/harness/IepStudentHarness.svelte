<script lang="ts">
  import Layout from "../../routes/(app)/iep/students/[id]/+layout.svelte";
  import Plan from "../../routes/(app)/iep/students/[id]/plan/+page.svelte";
</script>

<!-- The plan tab inside the layout of a student, as the router puts them together. -->
<Layout>
  {#snippet children()}
    <Plan />
  {/snippet}
</Layout>
