<script lang="ts">
  import "@fontsource/source-serif-4/400.css";
  import "@fontsource/source-serif-4/400-italic.css";
  import "@fontsource/source-serif-4/700.css";
  import { IepPrintText, IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { CONSENT_LABEL, NEED_BASIS_LABEL, PROGRAM_STATUS_LABEL, SECTION_TITLE, TEAM_ROLE_LABEL, ageLabel, amountLabel, rateLabel, sectionNumber } from "#lib/utils/iep-program.ts";
  import { adaptationRows, scheduleLines } from "#lib/utils/iep-program-print.ts";
  import type { IepProgram } from "#lib/validation/iep-program.ts";
  import SchoolFooter from "#lib/components/iep/print/SchoolFooter.svelte";
  import SchoolLetterhead from "#lib/components/iep/print/SchoolLetterhead.svelte";
  import PrintTable from "./PrintTable.svelte";

  // The IEP of the semester as the school keeps it on paper: nine numbered sections one after the other, read only.
  let { program }: { program: IepProgram } = $props();

  const content = $derived(program.content);
  const profile = $derived(program.profile);
  const RELATION = { FATHER: "Father", MOTHER: "Mother", GUARDIAN: "Guardian" } as const;
  const lists = $derived([
    { legend: IepProgramFieldText.INSTRUCTIONAL, items: content.SERVICES.accommodations.instructional },
    { legend: IepProgramFieldText.ENVIRONMENT, items: content.SERVICES.accommodations.environment },
    { legend: IepProgramFieldText.ASSESSMENT, items: content.SERVICES.accommodations.assessment },
  ]);
</script>

{#snippet heading(section: IepProgramSection)}
  <h2><span class="number">{sectionNumber(section)}</span>{SECTION_TITLE[section]}</h2>
{/snippet}

<article class="document">
  <SchoolLetterhead />
  <header class="cover">
    <p class="kind">{IepPrintText.TITLE}</p>
    <h1>{program.student.full_name}</h1>
    <p class="meta">
      <span>{program.semester.name}</span>
      <span>{program.semester.start_date} {IepProgramText.DATE_TO} {program.semester.end_date}</span>
      <span class="status">{PROGRAM_STATUS_LABEL[program.status]}</span>
      {#if program.approved_by}<span>{IepProgramText.APPROVED_BY} {program.approved_by}{#if program.approved_at}{" "}{IepPrintText.APPROVED_ON} {program.approved_at.slice(0, 10)}{/if}</span>{/if}
    </p>
  </header>

  <section>
    {@render heading(IepProgramSection.IDENTITY)}
    <dl>
      <div><dt>{IepProgramFieldText.NAME}</dt><dd>{program.student.full_name}</dd></div>
      <div><dt>{IepProgramFieldText.NIS}</dt><dd>{program.student.nis ?? ""}</dd></div>
      <div><dt>{IepProgramFieldText.BIRTH_DATE}</dt><dd>{profile.birth_date ?? ""}{#if profile.age}{" "}({ageLabel(profile.age)}){/if}</dd></div>
      <div><dt>{IepProgramFieldText.ADDRESS}</dt><dd>{profile.address ?? ""}</dd></div>
      <div><dt>{IepProgramFieldText.PHONE}</dt><dd>{profile.phone ?? ""}</dd></div>
      <div><dt>{IepProgramFieldText.NEED_BASIS}</dt><dd>{content.IDENTITY.need_basis ? NEED_BASIS_LABEL[content.IDENTITY.need_basis] : ""}</dd></div>
      <div><dt>{IepProgramFieldText.PLACEMENT}</dt><dd>{content.IDENTITY.placement ?? ""}</dd></div>
    </dl>
  </section>

  <section>
    {@render heading(IepProgramSection.TEAM)}
    <dl><div><dt>{IepProgramFieldText.IEP_STARTS}</dt><dd>{program.semester.start_date}</dd></div></dl>
    <table class="plain">
      <thead><tr><th scope="col">{IepProgramFieldText.ROLE}</th><th scope="col">{IepProgramFieldText.NAME}</th></tr></thead>
      <tbody>
        {#each profile.team as member, index (index)}
          <tr><th scope="row">{TEAM_ROLE_LABEL[member.role]}</th><td>{member.name ?? ""}{#if member.name && member.relationship}{" "}({RELATION[member.relationship]}){/if}</td></tr>
        {/each}
      </tbody>
    </table>
  </section>

  <section>
    {@render heading(IepProgramSection.PERFORMANCE)}
    {#if content.PERFORMANCE.assessments}
      <dl><div><dt>{IepProgramFieldText.ASSESSMENTS}</dt><dd>{content.PERFORMANCE.assessments}</dd></div></dl>
    {/if}
    {#each content.PERFORMANCE.areas as item (item.area)}
      <div class="block">
        <h3>{item.area}</h3>
        <dl>
          <div><dt>{IepProgramFieldText.STRENGTHS}</dt><dd>{item.strengths}</dd></div>
          <div><dt>{IepProgramFieldText.NEEDS}</dt><dd>{item.needs}</dd></div>
          <div><dt>{IepProgramFieldText.IMPACT}</dt><dd>{item.impact}</dd></div>
        </dl>
      </div>
    {/each}
  </section>

  <section>
    {@render heading(IepProgramSection.SERVICES)}
    <h3>{IepProgramFieldText.SUBJECT}</h3>
    <PrintTable column={IepProgramFieldText.SUBJECT} rows={adaptationRows(content.SERVICES.subjects.map((entry) => ({ name: entry.subject, adaptation: entry.adaptation })))} />
    <h3>{IepProgramFieldText.NON_ACADEMIC}</h3>
    <dl>
      {#if content.SERVICES.non_academic.duration}<div><dt>{IepProgramFieldText.DURATION}</dt><dd>{amountLabel(content.SERVICES.non_academic.duration)}</dd></div>{/if}
      {#if content.SERVICES.non_academic.frequency}<div><dt>{IepProgramFieldText.FREQUENCY}</dt><dd>{rateLabel(content.SERVICES.non_academic.frequency)}</dd></div>{/if}
      {#if content.SERVICES.non_academic.location}<div><dt>{IepProgramFieldText.LOCATION}</dt><dd>{content.SERVICES.non_academic.location}</dd></div>{/if}
    </dl>
    <PrintTable column={IepProgramFieldText.ITEMS} rows={adaptationRows(content.SERVICES.non_academic.items.map((entry) => ({ name: entry.item, adaptation: entry.adaptation })))} />
    {#each lists as list (list.legend)}
      {#if list.items.length > 0}
        <div class="block">
          <h3>{list.legend}</h3>
          <ul>{#each list.items as item (item)}<li>{item}</li>{/each}</ul>
        </div>
      {/if}
    {/each}
  </section>

  <section>
    {@render heading(IepProgramSection.GOALS)}
    {#each content.GOALS.goals as goal (goal.id)}
      <div class="block goal">
        <h3><span class="number">{goal.number}</span>{goal.area}</h3>
        <p>{goal.statement}</p>
        {#each goal.short_goals as short (short.id)}
          <div class="short">
            <p><strong>{short.number}</strong> {short.statement}</p>
            {#if short.strategies.length > 0}
              <ul class="strategies">{#each short.strategies as strategy (strategy.title)}<li><strong>{strategy.title}</strong><span>{strategy.description}</span></li>{/each}</ul>
            {/if}
          </div>
        {/each}
      </div>
    {/each}
  </section>

  <section>
    {@render heading(IepProgramSection.SCHEDULE)}
    {#each content.SCHEDULE.services as service, index (index)}
      <div class="service">
        <h3>{service.name}</h3>
        <dl class="lines">
          {#each scheduleLines(service) as line (line.label)}
            <div><dt>{line.label}</dt><dd>{line.value}</dd></div>
          {/each}
        </dl>
      </div>
    {/each}
  </section>

  <section>
    {@render heading(IepProgramSection.MEASURES)}
    <table class="grid">
      <tbody>
        <tr>
          <th scope="row">{IepProgramFieldText.METHODS}</th>
          <td>{#if content.MEASURES.methods.length > 0}<ul>{#each content.MEASURES.methods as method (method)}<li>{method}</li>{/each}</ul>{:else}{IepPrintText.NONE}{/if}</td>
        </tr>
        <tr>
          <th scope="row">{IepProgramFieldText.OTHER}</th>
          <td>{content.MEASURES.other || IepPrintText.NONE}</td>
        </tr>
        <tr>
          <th scope="row">{IepProgramFieldText.COMMUNICATION}</th>
          <td>{#if content.MEASURES.communication.length > 0}<ul>{#each content.MEASURES.communication as item (item)}<li>{item}</li>{/each}</ul>{:else}{IepPrintText.NONE}{/if}</td>
        </tr>
      </tbody>
    </table>
  </section>

  <section>
    {@render heading(IepProgramSection.HOME)}
    <ul class="home">
      {#each content.HOME.items as item, index (index)}
        <li>{#if item.title}<strong>{item.title}</strong>{/if}<span>{item.text}</span></li>
      {/each}
    </ul>
  </section>

  <section class="consent">
    {@render heading(IepProgramSection.CONSENT)}
    {#if content.CONSENT.decision}
      <dl>
        <div><dt>{IepProgramFieldText.DECISION}</dt><dd>{CONSENT_LABEL[content.CONSENT.decision]}</dd></div>
        <div><dt>{IepProgramFieldText.FULL_NAME}</dt><dd>{content.CONSENT.name}</dd></div>
        <div><dt>{IepProgramFieldText.DATE}</dt><dd>{content.CONSENT.date ?? ""}</dd></div>
      </dl>
    {/if}
    <div class="signatures">
      <div class="sign"><span class="line"></span><span>{IepPrintText.PARENT}</span><span class="small">{IepPrintText.SIGNATURE}, {IepPrintText.DATE}</span></div>
      <div class="sign"><span class="line"></span><span>{IepPrintText.COORDINATOR}</span><span class="small">{IepPrintText.SIGNATURE}, {IepPrintText.DATE}</span></div>
    </div>
  </section>

  <SchoolFooter note={IepPrintText.FOOTER_STAFF} />
</article>

<style lang="scss">
  // Dark on white, set for A4: sizes in millimetres and points, borders thin, no background but a light header row.
  .document {
    print-color-adjust: exact;
    font-family: var(--font-document);
    color: var(--color-text);
    background: var(--color-surface-card);
    font-size: 10.5pt;
    line-height: 1.45;
  }

  // The headings and the labels stay in the sans of the app, so the structure is easy to scan; the words are in the serif.
  h1,
  h2,
  h3,
  dt,
  thead th,
  .kind,
  .meta,
  .small,
  .signatures {
    font-family: var(--font-body);
  }

  h1,
  h2,
  h3 {
    font-weight: 700;
  }

  .cover {
    padding-bottom: 3mm;
    margin-bottom: 4mm;
    border-bottom: 0.5mm solid var(--color-text);
  }

  .kind {
    margin: 0;
    font-size: 9pt;
    color: var(--color-text-muted);
  }

  h1 {
    margin: 1mm 0;
    font-size: 18pt;
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 1mm 5mm;
    margin: 0;
    color: var(--color-text-muted);
    font-size: 9.5pt;
  }

  .status {
    font-weight: 700;
  }

  section {
    margin-bottom: 5mm;
  }

  h2 {
    display: flex;
    gap: 3mm;
    margin: 0 0 2mm;
    padding-bottom: 1mm;
    border-bottom: 0.3mm solid var(--color-border-strong);
    font-size: 12pt;
    break-after: avoid;
  }

  .number {
    min-width: 6mm;
    color: var(--color-text-muted);
  }

  .goal h3 {
    display: flex;
    gap: 3mm;
  }

  h3 {
    margin: 3mm 0 1mm;
    font-size: 10.5pt;
    break-after: avoid;
  }

  p {
    margin: 0 0 1.5mm;
  }

  dl {
    display: grid;
    gap: 1mm;
    margin: 0 0 2mm;
  }

  dl > div {
    display: grid;
    grid-template-columns: 42mm 1fr;
    gap: 3mm;
    // The label (sans) and its words (serif) sit on the same line of text.
    align-items: baseline;
    break-inside: avoid;
  }

  dt {
    color: var(--color-text-muted);
  }

  dd {
    margin: 0;
    white-space: pre-line;
  }

  ul {
    margin: 0;
    padding-left: 5mm;
  }

  .block {
    margin-top: 2mm;
    break-inside: avoid;
  }

  .short {
    margin: 1.5mm 0 0 6mm;
    padding-left: 3mm;
    border-left: 0.4mm solid var(--color-border-strong);
  }

  table {
    width: 100%;
    margin-bottom: 2mm;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 1.5mm 2mm;
    border: 0.3mm solid var(--color-text-muted);
    text-align: left;
    vertical-align: top;
    font-weight: 400;
  }

  thead th {
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-weight: 700;
  }

  tr {
    break-inside: avoid;
  }

  // Measuring Progress: what is measured on the left, how on the right, so the words are not packed side by side.
  .grid {
    font-size: 10pt;

    th {
      width: 42mm;
      background: var(--color-primary-soft);
      color: var(--color-primary);
      font-family: var(--font-body);
      font-weight: 700;
    }
  }

  .grid ul {
    padding-left: 4mm;
  }

  .service {
    margin-top: 5mm;
    break-inside: avoid;
  }

  .service h3 {
    margin-top: 0;
  }

  .lines > div {
    grid-template-columns: 38mm 1fr;
  }

  // The strategies: a bullet at the heading, the words under it.
  .strategies li {
    margin-bottom: 1.5mm;
  }

  .strategies strong,
  .strategies span {
    display: block;
  }

  .home {
    display: flex;
    flex-direction: column;
    gap: 2mm;
  }

  .home li {
    break-inside: avoid;
  }

  .home strong {
    display: block;
    font-size: 11pt;
  }

  .signatures {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12mm;
    margin-top: 18mm;
    break-inside: avoid;
  }

  .sign {
    display: flex;
    flex-direction: column;
    gap: 1mm;
  }

  .line {
    border-bottom: 0.3mm solid var(--color-text);
    height: 14mm;
  }

  .small {
    color: var(--color-text-muted);
    font-size: 8.5pt;
  }
</style>
