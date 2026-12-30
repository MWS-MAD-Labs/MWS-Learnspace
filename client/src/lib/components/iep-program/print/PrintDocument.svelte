<script lang="ts">
  import "@fontsource/source-serif-4/400.css";
  import "@fontsource/source-serif-4/400-italic.css";
  import "@fontsource/source-serif-4/700.css";
  import ReportBanner from "#lib/components/class-report/ReportBanner.svelte";
  import ReportPanel from "#lib/components/class-report/ReportPanel.svelte";
  import SchoolFooter from "#lib/components/iep/print/SchoolFooter.svelte";
  import { IepPrintText, IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { GENDER_LABEL } from "#lib/constants/academic.ts";
  import { ACCOMMODATION_KINDS, CONSENT_LABEL, NEED_BASIS_LABEL, parentsLabel, PROGRAM_STATUS_LABEL, SECTION_TITLE, TEAM_ROLE_LABEL, ageLabel, amountLabel, rateLabel, sectionNumber } from "#lib/utils/iep-program.ts";
  import { adaptationRows, scheduleLines } from "#lib/utils/iep-program-print.ts";
  import type { IepProgram } from "#lib/validation/iep-program.ts";
  import PrintTable from "./PrintTable.svelte";

  // The IEP of the semester as the school keeps it on paper: nine numbered sections one after the other, read only, every part in a table.
  // `screen` sets it in the page, the whole width of it, on the rainbow of the school in a panel, as the reports are.
  let { program, screen = false }: { program: IepProgram; screen?: boolean } = $props();

  const content = $derived(program.content);
  const profile = $derived(program.profile);
  const RELATION = { FATHER: "Father", MOTHER: "Mother", GUARDIAN: "Guardian" } as const;
  const lists = $derived(ACCOMMODATION_KINDS.map(({ key, label }) => ({ label, items: content.SERVICES.accommodations[key] })).filter((list) => list.items.length > 0));
  const nonAcademic = $derived(
    [
      [IepProgramFieldText.DURATION, content.SERVICES.non_academic.duration ? amountLabel(content.SERVICES.non_academic.duration) : ""],
      [IepProgramFieldText.FREQUENCY, content.SERVICES.non_academic.frequency ? rateLabel(content.SERVICES.non_academic.frequency) : ""],
      [IepProgramFieldText.LOCATION, content.SERVICES.non_academic.location ?? ""],
    ].filter(([, value]) => value !== ""),
  );
</script>

{#snippet band(title: string, number?: number)}
  <!-- The title of a part is the heading row of a table, as the parts under it are. -->
  <table class="band"><thead><tr><th scope="col"><h2>{#if number}<span class="number">{number}</span>{/if}{title}</h2></th></tr></thead></table>
{/snippet}

{#snippet heading(section: IepProgramSection)}
  {@render band(SECTION_TITLE[section], sectionNumber(section))}
{/snippet}

{#snippet banner()}
  <ReportBanner title={IepPrintText.TITLE} />
{/snippet}

{#snippet sheet()}
  <table class="facts">
    <tbody>
      <tr><th scope="row">{IepPrintText.STUDENT_NAME}</th><td>{program.student.full_name}</td></tr>
      <tr><th scope="row">{IepProgramFieldText.NIS}</th><td>{program.student.nis ?? ""}</td></tr>
      <tr><th scope="row">{IepProgramText.SEMESTER}</th><td>{program.semester.name}</td></tr>
      {#if profile.unit}<tr><th scope="row">{IepProgramText.UNIT}</th><td>{profile.unit}</td></tr>{/if}
      <tr><th scope="row">{IepPrintText.PERIOD}</th><td>{program.semester.start_date} {IepProgramText.DATE_TO} {program.semester.end_date}</td></tr>
      <tr><th scope="row">{IepPrintText.STATUS}</th><td>{PROGRAM_STATUS_LABEL[program.status]}</td></tr>
      {#if program.approved_by}<tr><th scope="row">{IepProgramText.APPROVED_BY}</th><td>{program.approved_by}{#if program.approved_at}{" "}{IepPrintText.APPROVED_ON} {program.approved_at.slice(0, 10)}{/if}</td></tr>{/if}
    </tbody>
  </table>

  {@render heading(IepProgramSection.IDENTITY)}
  <table class="facts">
    <tbody>
      <tr><th scope="row">{IepProgramFieldText.GENDER}</th><td>{GENDER_LABEL[profile.gender]}</td></tr>
      <tr><th scope="row">{IepProgramFieldText.BIRTH_DATE}</th><td>{profile.birth_date ?? ""}{#if profile.age}{" "}({ageLabel(profile.age)}){/if}</td></tr>
      <tr><th scope="row">{IepProgramFieldText.PARENTS}</th><td>{parentsLabel(profile.parents)}</td></tr>
      <tr><th scope="row">{IepProgramFieldText.ADDRESS}</th><td>{profile.address ?? ""}</td></tr>
      <tr><th scope="row">{IepProgramFieldText.PHONE}</th><td>{profile.phone ?? ""}</td></tr>
      <tr><th scope="row">{IepProgramFieldText.NEED_BASIS}</th><td>{content.IDENTITY.need_basis ? NEED_BASIS_LABEL[content.IDENTITY.need_basis] : ""}</td></tr>
      <tr><th scope="row">{IepProgramFieldText.PLACEMENT}</th><td>{content.IDENTITY.placement ?? ""}</td></tr>
    </tbody>
  </table>

  {@render heading(IepProgramSection.TEAM)}
  <table class="plain">
    <thead><tr><th scope="col">{IepProgramFieldText.ROLE}</th><th scope="col">{IepProgramFieldText.NAME}</th></tr></thead>
    <tbody>
      {#each profile.team as member, index (index)}
        <tr><th scope="row">{TEAM_ROLE_LABEL[member.role]}</th><td>{member.name ?? ""}{#if member.name && member.relationship}{" "}({RELATION[member.relationship]}){/if}</td></tr>
      {/each}
    </tbody>
  </table>

  {@render heading(IepProgramSection.PERFORMANCE)}
  {#if content.PERFORMANCE.assessments}
    <table class="facts">
      <tbody><tr><th scope="row">{IepProgramFieldText.ASSESSMENTS}</th><td>{content.PERFORMANCE.assessments}</td></tr></tbody>
    </table>
  {/if}
  <!-- As the document has it: strengths, needs, and the impact on learning, each a table of its areas. -->
  {#each [{ title: IepProgramFieldText.STRENGTHS, rows: content.PERFORMANCE.strengths.map((item) => [item.area, item.text]) }, { title: IepProgramFieldText.NEEDS, rows: content.PERFORMANCE.needs.map((item) => [item.area, item.text]) }, { title: IepProgramFieldText.IMPACT, rows: content.PERFORMANCE.impacts.map((item) => [item.area, item.text]) }] as part (part.title)}
    {#if part.rows.length > 0}
      <table class="facts block">
        <thead><tr><th scope="col" colspan="2" class="title">{part.title}</th></tr></thead>
        <tbody>
          {#each part.rows as [area, words] (area)}
            <tr><th scope="row">{area}</th><td>{words}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/each}

  {@render heading(IepProgramSection.SERVICES)}
  <PrintTable title={IepProgramFieldText.ACADEMIC} column={IepProgramFieldText.SUBJECT} rows={adaptationRows(content.SERVICES.subjects.map((entry) => ({ name: entry.subject, adaptation: entry.adaptation })))} />
  {#if nonAcademic.length > 0}
    <table class="facts block">
      <thead><tr><th scope="col" colspan="2" class="title">{IepProgramFieldText.NON_ACADEMIC}</th></tr></thead>
      <tbody>
        {#each nonAcademic as [label, value] (label)}<tr><th scope="row">{label}</th><td>{value}</td></tr>{/each}
      </tbody>
    </table>
  {/if}
  {#if content.SERVICES.non_academic.items.length > 0}
    <PrintTable title={nonAcademic.length > 0 ? undefined : IepProgramFieldText.NON_ACADEMIC} column={IepProgramFieldText.SERVICE} rows={adaptationRows(content.SERVICES.non_academic.items.map((entry) => ({ name: entry.item, adaptation: entry.adaptation })))} />
  {/if}
  {#if lists.length > 0}
    <table class="facts">
      <thead><tr><th scope="col" colspan="2" class="title">{IepProgramFieldText.ACCOMMODATIONS}</th></tr></thead>
      <tbody>
        {#each lists as list (list.label)}<tr><th scope="row">{list.label}</th><td><ul>{#each list.items as item (item)}<li>{item}</li>{/each}</ul></td></tr>{/each}
      </tbody>
    </table>
  {/if}

  {@render heading(IepProgramSection.GOALS)}
  {#each content.GOALS.goals as goal (goal.id)}
    <table class="facts block goal">
      <thead><tr><th scope="col" colspan="2" class="title">{IepProgramFieldText.LONG_GOAL} {goal.number}</th></tr></thead>
      <tbody>
        <tr><td colspan="2">{goal.statement}</td></tr>
        {#each goal.short_goals as short (short.id)}
          <tr>
            <th scope="row" class="tag-col">{short.number}</th>
            <td>
              {short.statement}
              {#if short.strategies.length > 0}
                <ul class="strategies">{#each short.strategies as strategy (strategy.title)}<li><strong>{strategy.title}</strong><span>{strategy.description}</span></li>{/each}</ul>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/each}
  {#if content.GOALS.learning.length > 0}
    <table class="learning">
      <thead><tr><th scope="col">{IepProgramFieldText.LEARNING}</th><th scope="col">{IepProgramFieldText.EXPECTATION_STRATEGIES}</th><th scope="col">{IepProgramFieldText.EXPECTATION_ASSESSMENTS}</th></tr></thead>
      <tbody>
        {#each content.GOALS.learning as item, index (index)}
          <tr>
            <td class="words">{item.expectation}</td>
            {#each [item.strategies, item.assessments] as list, column (column)}<td>{#if list.length > 0}<ul>{#each list as line, at (at)}<li>{line}</li>{/each}</ul>{/if}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}

  {@render heading(IepProgramSection.SCHEDULE)}
  {#each content.SCHEDULE.services as service, index (index)}
    <table class="facts block">
      <thead><tr><th scope="col" colspan="2" class="title">{service.name}</th></tr></thead>
      <tbody>
        {#each scheduleLines(service) as line (line.label)}<tr><th scope="row">{line.label}</th><td>{line.value}</td></tr>{/each}
      </tbody>
    </table>
  {/each}

  {@render heading(IepProgramSection.MEASURES)}
  <table class="facts">
    <tbody>
      <tr>
        <th scope="row">{IepProgramFieldText.METHODS}</th>
        <td>
          {#if content.MEASURES.methods.length > 0}<ul>{#each content.MEASURES.methods as method (method)}<li>{method}</li>{/each}</ul>{/if}
          {#if content.MEASURES.other}<strong>{IepProgramFieldText.OTHER}</strong><br />{content.MEASURES.other}{/if}
          {#if content.MEASURES.methods.length === 0 && !content.MEASURES.other}{IepPrintText.NONE}{/if}
        </td>
      </tr>
      <tr>
        <th scope="row">{IepProgramFieldText.COMMUNICATION}</th>
        <td>{#if content.MEASURES.communication.length > 0}<ul>{#each content.MEASURES.communication as item (item)}<li>{item}</li>{/each}</ul>{:else}{IepPrintText.NONE}{/if}</td>
      </tr>
    </tbody>
  </table>

  {@render heading(IepProgramSection.HOME)}
  <table class="facts">
    <tbody>
      {#each content.HOME.items as item, index (index)}
        <tr><th scope="row">{item.title ?? ""}</th><td>{item.text}</td></tr>
      {/each}
    </tbody>
  </table>

  {@render heading(IepProgramSection.CONSENT)}
  {#if content.CONSENT.decision}
    <table class="facts">
      <tbody>
        <tr><th scope="row">{IepProgramFieldText.DECISION}</th><td>{CONSENT_LABEL[content.CONSENT.decision]}</td></tr>
        <tr><th scope="row">{IepProgramFieldText.FULL_NAME}</th><td>{content.CONSENT.name}</td></tr>
        <tr><th scope="row">{IepProgramFieldText.DATE}</th><td>{content.CONSENT.date ?? ""}</td></tr>
      </tbody>
    </table>
  {/if}
  <table class="signatures">
    <thead><tr><th scope="col">{IepPrintText.PARENT}</th><th scope="col">{IepPrintText.COORDINATOR}</th></tr></thead>
    <tbody><tr><td class="sign-room"></td><td class="sign-room"></td></tr></tbody>
  </table>
{/snippet}

{#if screen}
  <ReportPanel note="{IepPrintText.FOOTER_FAMILY} {program.student.full_name}.">
    {@render banner()}
    <section class="leaf document">{@render sheet()}</section>
  </ReportPanel>
{:else}
  <article class="document framed">
    {@render banner()}
    {@render sheet()}
    <SchoolFooter note={IepPrintText.FOOTER_STAFF} />
  </article>
{/if}

<style lang="scss">
  // Dark on white, set for A4: sizes in millimetres and points, bordered tables, a shaded heading row, the serif for the words.
  .framed {
    padding: 5mm;
    border: 1.2mm solid transparent;
    border-image: linear-gradient(90deg, var(--sheet-purple) 0 14.28%, var(--sheet-indigo) 0 28.56%, var(--sheet-blue) 0 42.84%, var(--sheet-green) 0 57.12%, var(--sheet-yellow) 0 71.4%, var(--sheet-orange) 0 85.68%, var(--sheet-red) 0) 1;
  }

  .document {
    print-color-adjust: exact;
    font-family: var(--font-document);
    color: var(--color-text);
    background: var(--color-surface-card);
    font-size: 10.5pt;
    line-height: 1.45;
  }

  h2,
  th,
  .signatures {
    font-family: var(--font-body);
  }

  h2 {
    margin: 0;
    font-size: 11pt;
    font-weight: 700;
  }

  .number {
    margin-inline-end: 2mm;
  }

  table {
    width: 100%;
    margin-bottom: 4mm;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 1.5mm 2.5mm;
    border: 0.3mm solid var(--color-text);
    text-align: left;
    vertical-align: top;
  }

  th {
    font-weight: 700;
  }

  // The title of a part: one shaded row across the width, the table of the part under it.
  .band {
    margin: 5mm 0 0;
    break-after: avoid;

    th {
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }

    + table {
      margin-top: -0.3mm;
    }
  }

  // A table of labels and what they say: the label in a narrow shaded column.
  .facts tbody th {
    width: 42mm;
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  // A word longer than the column breaks, so a table never runs off the paper.
  .facts td {
    overflow-wrap: anywhere;
  }

  .facts thead .title,
  .plain thead th,
  .learning thead th,
  .signatures th {
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  .signatures th {
    width: 50%;
    text-align: center;
  }

  .sign-room {
    height: 22mm;
  }

  .tag-col {
    width: 32mm;
    white-space: nowrap;
  }

  .facts tbody th.tag-col {
    width: 32mm;
  }

  .learning {
    table-layout: fixed;

    th:first-child {
      width: 42%;
    }

    td {
      overflow-wrap: anywhere;
    }

    .words {
      white-space: pre-line;
    }
  }

  .block {
    break-inside: avoid;
  }

  .plain tbody th {
    width: 60mm;
    font-weight: 400;
  }

  ul {
    margin: 0;
    padding-inline-start: 1.3em;
  }

  .strategies {
    margin-top: 1.5mm;
    list-style: none;
    padding: 0;
  }

  .strategies li {
    margin-bottom: 1.5mm;
  }

  .strategies strong {
    display: block;
  }

  tr {
    break-inside: avoid;
  }
</style>
