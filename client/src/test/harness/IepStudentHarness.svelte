<script lang="ts">
  import Layout from "../../routes/(app)/iep/students/[id]/+layout.svelte";
  import Progress from "../../routes/(app)/iep/students/[id]/+page.svelte";
</script>

<!-- The Progress tab inside the layout of a student, as the router puts them together. -->
<Layout>
  {#snippet children()}
    <Progress />
  {/snippet}
</Layout>
