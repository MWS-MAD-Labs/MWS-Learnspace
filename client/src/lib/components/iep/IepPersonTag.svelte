<script lang="ts">
  import { RoleBadge } from "#lib/components/ui/index.ts";
  import { displayRole, roleTone } from "#lib/utils/user.ts";
  import type { IepPerson } from "#lib/utils/iep-report-timeline.ts";

  // Who acted, and in what role: the name with the role in the colour that role has everywhere else, so the teacher, the coordinator, the
  // director and anyone else (an administrator) are told apart at once.
  let { person }: { person: IepPerson } = $props();
</script>

<span class="person" title={person.email}>
  <span class="name">{person.name}</span>
  <RoleBadge label={displayRole(person.role)} tone={roleTone(person.permissions)} />
</span>

<style lang="scss">
  .person {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .name {
    font-weight: 600;
  }
</style>
