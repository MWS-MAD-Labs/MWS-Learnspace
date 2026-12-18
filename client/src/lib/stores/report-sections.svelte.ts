import { createReportSection, orderReportSections, removeReportSection, updateReportSection } from "#lib/api/class-report-api.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ReportScale, ReportSectionsText } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { TableViewState } from "#lib/stores/table-view.svelte.ts";
import { coverRows, coverSearchTexts, emptySectionForm, type CoverRow, movedIds, sectionFormChanged, sectionFormOf, sectionNameTaken } from "#lib/utils/report-sections.ts";
import { saveGradeSectionSchema, type GradeSection, type SaveGradeSection, type SetupGrade } from "#lib/validation/class-report.ts";

// The Monthly Sections of the grade open in Report Setup: the dialog to add or change one, its order, and taking one out.
export class ReportSectionsState {
  constructor(
    private readonly grade: () => SetupGrade | null,
    private readonly onSections: (gradeId: string, sections: GradeSection[]) => void,
  ) {}

  form = $state<SaveGradeSection | null>(null);
  // The section being changed; null while adding one.
  editing = $state<GradeSection | null>(null);
  saving = $state(false);
  busy = $state(false);
  refusal = $state<string | null>(null);

  get sections(): GradeSection[] {
    return this.grade()?.sections ?? [];
  }

  get canAdd() {
    return this.grade() !== null && this.sections.length < LIMITS.REPORT_SECTIONS_MAX && !this.busy;
  }

  // The subjects of the grade to choose what a section covers, with search and paging.
  readonly coverView = new TableViewState<CoverRow>({ rows: () => coverRows(this.grade()), searchTexts: coverSearchTexts, sortValue: () => "" });

  get coveredCount() {
    return this.form?.subject_ids.length ?? 0;
  }

  get nameTaken() {
    return this.form !== null && sectionNameTaken(this.form.name, this.sections, this.editing?.id ?? null);
  }

  get canSave() {
    if (this.form === null || this.saving || this.nameTaken || !saveGradeSectionSchema.safeParse(this.form).success) return false;
    return this.editing === null || sectionFormChanged(this.form, sectionFormOf(this.editing));
  }

  openAdd() {
    this.coverView.setSearch("");
    this.editing = null;
    this.form = emptySectionForm();
    this.refusal = null;
  }

  openEdit(section: GradeSection) {
    this.coverView.setSearch("");
    this.editing = section;
    this.form = sectionFormOf(section);
    this.refusal = null;
  }

  close() {
    this.form = null;
    this.editing = null;
    this.refusal = null;
  }

  setName(name: string) {
    if (this.form) this.form.name = name;
  }

  setScale(scale: ReportScale) {
    if (this.form) this.form.scale = scale;
  }

  setByReligion(on: boolean) {
    if (this.form) this.form.by_religion = on;
  }

  toggleSubject(id: string, on: boolean) {
    if (!this.form) return;
    const rest = this.form.subject_ids.filter((row) => row !== id);
    this.form.subject_ids = on ? [...rest, id] : rest;
  }

  async save() {
    const grade = this.grade();
    if (!this.canSave || !this.form || !grade) return;
    const body = saveGradeSectionSchema.parse(this.form);
    this.saving = true;
    this.refusal = null;
    const result = this.editing ? await updateReportSection(this.editing.id, body) : await createReportSection(grade.id, body);
    this.saving = false;
    if (!this.applied(grade.id, result)) return void (this.refusal = "message" in result ? result.message : ReportSectionsText.FAILED);
    this.close();
    toast.success(ReportSectionsText.SAVED);
  }

  async remove(section: GradeSection) {
    const grade = this.grade();
    if (!grade || this.busy) return;
    if (!(await confirm.ask({ title: ReportSectionsText.REMOVE_TITLE, message: `${section.name}: ${ReportSectionsText.REMOVE_MESSAGE}`, confirmLabel: ReportSectionsText.REMOVE_CONFIRM }))) return;
    this.busy = true;
    const result = await removeReportSection(section.id);
    this.busy = false;
    if (!this.applied(grade.id, result)) return void toast.error("message" in result ? result.message : ReportSectionsText.FAILED);
    toast.success(ReportSectionsText.REMOVED);
  }

  async move(section: GradeSection, step: -1 | 1) {
    const grade = this.grade();
    if (!grade || this.busy) return;
    const ids = movedIds(this.sections, section.id, step);
    if (ids.every((id, index) => this.sections[index]?.id === id)) return;
    this.busy = true;
    const result = await orderReportSections(grade.id, ids);
    this.busy = false;
    if (!this.applied(grade.id, result)) toast.error("message" in result ? result.message : ReportSectionsText.FAILED);
  }

  private applied(gradeId: string, result: ChangeResult<GradeSection[]>) {
    if (result.status !== LoadStatus.OK) return false;
    this.onSections(gradeId, result.data);
    return true;
  }
}
