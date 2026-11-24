<script lang="ts">
  import Layout from "../../routes/(app)/iep/students/[id]/+layout.svelte";
  import GoalForm from "../../routes/(app)/iep/students/[id]/plan/goal/+page.svelte";
</script>

<!-- The page where a goal is written inside the layout of a student, as the router puts them together. -->
<Layout>
  {#snippet children()}
    <GoalForm />
  {/snippet}
</Layout>
