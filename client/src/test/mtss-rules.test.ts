import { describe, expect, it } from "vitest";
import { MtssText, NavLabel } from "#lib/constants/copy.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { MtssArea, MtssCaseStep, MtssSafetyFact, MtssSafetyOutcome, MtssTab, MtssTier } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { visibleNavSections } from "#lib/utils/navigation.ts";
import { canGoToStep, canKeepStrategies, canOpenCase, caseFormErrors, caseUpdateBody, emptyCaseForm, emptyStrategyForm, hasErrors, mtssTabs, openCaseBody, outcomeOf, pointsOf, stepErrors, strategyBody, strategyFormErrors, tagsOf } from "#lib/utils/mtss.ts";

const READ = [Permission.USE, Permission.MTSS_READ];
const labelsFor = (permissions: Permission[]) => visibleNavSections(permissions, NAV_SECTIONS).flatMap((section) => section.items.map((item) => item.label));

describe("who sees and does what in MTSS", () => {
  it("shows the menu item only to someone who may read MTSS", () => {
    expect(labelsFor([Permission.USE])).not.toContain(NavLabel.MTSS);
    expect(labelsFor([Permission.USE, Permission.MTSS_WRITE])).not.toContain(NavLabel.MTSS);
    expect(labelsFor(READ)).toContain(NavLabel.MTSS);
  });

  it("gives a reader both views and anyone else none", () => {
    expect(mtssTabs(READ).map((tab) => tab.value)).toEqual([MtssTab.CASES, MtssTab.STRATEGIES]);
    expect(mtssTabs([Permission.USE])).toEqual([]);
  });

  it("lets a teacher who writes or a manager open a case, and only a manager keep the library", () => {
    expect(canOpenCase(READ)).toBe(false);
    expect(canOpenCase([...READ, Permission.MTSS_WRITE])).toBe(true);
    expect(canOpenCase([...READ, Permission.MTSS_MANAGE])).toBe(true);
    expect(canKeepStrategies([...READ, Permission.MTSS_WRITE])).toBe(false);
    expect(canKeepStrategies([...READ, Permission.MTSS_MANAGE])).toBe(true);
  });
});

describe("the lines and tags a strategy is written in", () => {
  it("makes points of lines, trimmed and without blanks", () => {
    expect(pointsOf("  Greet \n\n Set a goal\r\n   \nReview")).toEqual(["Greet", "Set a goal", "Review"]);
    expect(pointsOf("")).toEqual([]);
  });

  it("makes tags of a comma list, lower case, once each", () => {
    expect(tagsOf("Mentor, daily,MENTOR, ,reading")).toEqual(["mentor", "daily", "reading"]);
  });
});

describe("the strategy form", () => {
  const whole = () => ({ ...emptyStrategyForm(), name: "Check In", overview: "o", how_it_works: "h", tiers: [MtssTier.TIER_2], areas: [MtssArea.SEL] });

  it("wants a name, an overview, how it works, a tier and one to four areas", () => {
    expect(Object.keys(strategyFormErrors(emptyStrategyForm())).sort()).toEqual(["areas", "how_it_works", "name", "overview", "tiers"]);
    expect(hasErrors(strategyFormErrors(whole()))).toBe(false);
    expect(strategyFormErrors({ ...whole(), areas: [MtssArea.SEL, MtssArea.BEHAVIOR, MtssArea.ENGLISH, MtssArea.LITERACY, MtssArea.OTHER] }).areas).toBe(MtssText.ERROR_STRATEGY_AREAS);
  });

  it("holds the lines, minutes and tags to the same limits as the server", () => {
    expect(strategyFormErrors({ ...whole(), steps: Array.from({ length: 11 }, (_, index) => `s${index}`).join("\n") }).steps).toBe(MtssText.ERROR_POINTS);
    expect(strategyFormErrors({ ...whole(), materials: "x".repeat(241) }).materials).toBe(MtssText.ERROR_POINTS);
    expect(strategyFormErrors({ ...whole(), duration: "4" }).duration).toBe(MtssText.ERROR_DURATION);
    expect(strategyFormErrors({ ...whole(), duration: "241" }).duration).toBe(MtssText.ERROR_DURATION);
    expect(strategyFormErrors({ ...whole(), duration: "12.5" }).duration).toBe(MtssText.ERROR_DURATION);
    expect(hasErrors(strategyFormErrors({ ...whole(), duration: "10" }))).toBe(false);
    expect(strategyFormErrors({ ...whole(), tags: Array.from({ length: 9 }, (_, index) => `t${index}`).join(",") }).tags).toBe(MtssText.ERROR_TAGS);
    expect(strategyFormErrors({ ...whole(), tags: "x".repeat(31) }).tags).toBe(MtssText.ERROR_TAGS);
  });

  it("sends trimmed text, points, minutes or null, and tags", () => {
    const body = strategyBody({ ...whole(), name: " Check In ", steps: "a\n b ", duration: "", tags: "A, b" });

    expect(body).toMatchObject({ name: "Check In", steps: ["a", "b"], duration_minutes: null, tags: ["a", "b"], group_friendly: false });
    expect(strategyBody({ ...whole(), duration: "15" }).duration_minutes).toBe(15);
  });
});

describe("the case form", () => {
  const whole = () => ({ ...emptyCaseForm(), student_id: "s1", areas: [MtssArea.LITERACY], concern: "c", strengths: "s" });

  it("wants a student, one to four areas, a concern and strengths", () => {
    expect(Object.keys(caseFormErrors(emptyCaseForm(), true)).sort()).toEqual(["areas", "concern", "strengths", "student_id"]);
    expect(Object.keys(caseFormErrors(emptyCaseForm(), false)).sort()).toEqual(["areas", "concern", "strengths"]);
    expect(hasErrors(caseFormErrors(whole(), true))).toBe(false);
  });

  it("judges the safety screen as the server does", () => {
    const facts = (...on: MtssSafetyFact[]) => ({ ...emptyCaseForm().safety, ...Object.fromEntries(on.map((fact) => [fact, true])) });

    expect(outcomeOf(facts())).toBe(MtssSafetyOutcome.CLEAR_FOR_MTSS);
    for (const fact of [MtssSafetyFact.IMMEDIATE_DANGER, MtssSafetyFact.SAFEGUARDING, MtssSafetyFact.SELF_HARM_OR_THREAT, MtssSafetyFact.MEDICAL_CONCERN]) {
      expect(outcomeOf(facts(fact))).toBe(MtssSafetyOutcome.STOP_AND_ESCALATE);
    }
    expect(outcomeOf(facts(MtssSafetyFact.DEVELOPMENTAL_NEED))).toBe(MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY);
    expect(outcomeOf(facts(MtssSafetyFact.FORMAL_REQUEST, MtssSafetyFact.IMMEDIATE_DANGER))).toBe(MtssSafetyOutcome.STOP_AND_ESCALATE);
  });

  it("takes a pathway reference only beside a formal pathway", () => {
    const clear = { ...whole(), pathway_reference: "SE-1" };
    const parallel = { ...clear, safety: { ...clear.safety, [MtssSafetyFact.FORMAL_REQUEST]: true } };

    expect(caseFormErrors(clear, true).pathway_reference).toBe(MtssText.ERROR_PATHWAY);
    expect(hasErrors(caseFormErrors(parallel, true))).toBe(false);
    expect(openCaseBody(clear).safety.pathway_reference).toBeNull();
    expect(openCaseBody(parallel).safety.pathway_reference).toBe("SE-1");
  });

  it("sends trimmed text and null for what is left empty", () => {
    const body = openCaseBody({ ...whole(), concern: " c ", student_voice: "  ", family_input: " f " });

    expect(body).toMatchObject({ student_id: "s1", concern: "c", student_voice: null, family_input: "f" });
    expect(caseUpdateBody({ areas: [MtssArea.SEL], concern: " c ", strengths: "s", student_voice: "", family_input: "" }, 3)).toEqual({ areas: [MtssArea.SEL], concern: "c", strengths: "s", student_voice: null, family_input: null, expected_version: 3 });
  });
});

describe("the steps that open a case", () => {
  const whole = () => ({ ...emptyCaseForm(), student_id: "s1", areas: [MtssArea.LITERACY], concern: "c", strengths: "s" });
  const keys = (form: ReturnType<typeof whole>, step: MtssCaseStep) => Object.keys(stepErrors(form, step)).sort();

  it("holds each step to its own part of the form", () => {
    const empty = emptyCaseForm();

    expect(keys(empty, MtssCaseStep.STUDENT)).toEqual(["student_id"]);
    expect(keys(empty, MtssCaseStep.CONCERN)).toEqual(["areas", "concern", "strengths"]);
    expect(keys(empty, MtssCaseStep.SAFETY)).toEqual([]);
    expect(keys(empty, MtssCaseStep.REVIEW)).toEqual(["areas", "concern", "strengths", "student_id"]);
    expect(keys({ ...whole(), pathway_reference: "SE-1" }, MtssCaseStep.SAFETY)).toEqual(["pathway_reference"]);
    expect(keys(whole(), MtssCaseStep.REVIEW)).toEqual([]);
  });

  it("goes back freely, and ahead only when everything before the step is right", () => {
    const empty = emptyCaseForm();

    expect(canGoToStep(empty, MtssCaseStep.CONCERN, MtssCaseStep.STUDENT)).toBe(true);
    expect(canGoToStep(empty, MtssCaseStep.STUDENT, MtssCaseStep.CONCERN)).toBe(false);
    expect(canGoToStep({ ...empty, student_id: "s1" }, MtssCaseStep.STUDENT, MtssCaseStep.CONCERN)).toBe(true);
    expect(canGoToStep({ ...empty, student_id: "s1" }, MtssCaseStep.STUDENT, MtssCaseStep.REVIEW)).toBe(false);
    expect(canGoToStep(whole(), MtssCaseStep.STUDENT, MtssCaseStep.REVIEW)).toBe(true);
  });

  it("does not go past the safety step when the screen stops the case", () => {
    const stopped = { ...whole(), safety: { ...emptyCaseForm().safety, [MtssSafetyFact.IMMEDIATE_DANGER]: true } };

    expect(canGoToStep(stopped, MtssCaseStep.CONCERN, MtssCaseStep.SAFETY)).toBe(true);
    expect(canGoToStep(stopped, MtssCaseStep.SAFETY, MtssCaseStep.REVIEW)).toBe(false);
  });
});
