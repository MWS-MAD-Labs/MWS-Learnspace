<script lang="ts">
  import { Badge, Card } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import { iepProgramPrintRoute } from "#lib/constants/routes.ts";
  import { PROGRAM_STATUS_LABEL, PROGRAM_STATUS_TONE } from "#lib/utils/iep-program.ts";
  import type { IepProgram } from "#lib/validation/iep-program.ts";

  // The IEP of the semester as a document for paper: where it stands, and the way to its sheet. The reports of the semester are beside it.
  let { program, studentId }: { program: IepProgram; studentId: string } = $props();
</script>

<Card>
  <section class="document" aria-labelledby="iep-document-title">
    <h2 id="iep-document-title">{IepProgramText.DOCUMENT}</h2>
    <p class="line">
      <span class="name">{program.semester.name}</span>
      <span class="muted">{program.semester.start_date} {IepProgramText.DATE_TO} {program.semester.end_date}</span>
      <Badge label={PROGRAM_STATUS_LABEL[program.status]} tone={PROGRAM_STATUS_TONE[program.status]} />
      <a class="open" href="{iepProgramPrintRoute(studentId)}?program={program.id}">{IepProgramText.OPEN_SHEET}</a>
      <a class="open" href="#semester-reports">{IepProgramText.SEMESTER_REPORTS}</a>
    </p>
  </section>
</Card>

<style lang="scss">
  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-sm);
  }

  .name {
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
  }

  .open {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
