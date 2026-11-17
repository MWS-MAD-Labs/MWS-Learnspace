import { fetchMtssCase, setMtssCaseLead, setMtssCaseTeam, updateMtssCase } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { MtssTeamRole, type MtssArea } from "#lib/constants/mtss.ts";
import { caseFormErrors, caseUpdateBody, hasErrors, toCaseForm, type CaseForm } from "#lib/utils/mtss.ts";
import type { MtssCase, MtssPerson } from "#lib/validation/mtss.ts";
import { Baseline } from "./baseline.svelte.ts";
import { MtssPersonPicker } from "./mtss-person-picker.svelte.ts";
import { toast } from "./toast.svelte.ts";

type EditForm = Pick<CaseForm, "areas" | "concern" | "strengths" | "student_voice" | "family_input">;

// State of one case: what it holds, and the three things a person can do to it at intake: edit it, hand it over, set its team.
export class MtssCaseState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  item = $state<MtssCase | null>(null);
  // Edit.
  edit = $state<EditForm | null>(null);
  touched = $state(false);
  saving = $state(false);
  refusal = $state<string | null>(null);
  // Lead.
  leadOpen = $state(false);
  chosenLead = $state<MtssPerson | null>(null);
  readonly leadPicker = new MtssPersonPicker("LEAD");
  // Team: the members as they will be saved, without the lead, who is always on it.
  teamOpen = $state(false);
  team = $state<{ person_id: string; name: string }[]>([]);
  readonly teamPicker = new MtssPersonPicker("MEMBER");
  readonly #baseline = new Baseline(() => this.edit);
  readonly #teamBaseline = new Baseline(() => this.team);

  readonly editErrors = $derived(this.edit ? caseFormErrors({ ...this.edit, student_id: "x", safety: {} as CaseForm["safety"], pathway_reference: "" }, false) : {});
  readonly canSaveEdit = $derived(this.edit !== null && !hasErrors(this.editErrors) && !this.saving && this.#baseline.dirty);
  readonly canSaveLead = $derived(this.chosenLead !== null && this.chosenLead.person_id !== this.item?.lead.person_id && !this.saving);
  readonly canSaveTeam = $derived(this.teamOpen && !this.saving && this.#teamBaseline.dirty && this.team.length <= LIMITS.MTSS_CASE_TEAM_MAX);
  readonly canAddMember = $derived(this.team.length < LIMITS.MTSS_CASE_TEAM_MAX);

  async load(id: string) {
    this.status = LoadStatus.LOADING;
    const result = await fetchMtssCase(id);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.item = result.data;
    this.status = LoadStatus.OK;
  }

  // The case again, without the loader, after something changed it elsewhere on the page.
  async refresh() {
    if (!this.item) return;
    const result = await fetchMtssCase(this.item.id);
    if (result.status === LoadStatus.OK) this.item = result.data;
  }

  // After a change: the case as the server now has it. A refusal because the case moved on reads it again.
  async #result(result: Awaited<ReturnType<typeof updateMtssCase>>, saved: MtssText): Promise<boolean> {
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.item = result.data;
        toast.success(saved);
        return true;
      case LoadStatus.INVALID:
        this.refusal = result.message;
        return false;
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        if (this.item) await this.load(this.item.id);
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }

  openEdit() {
    if (!this.item?.can_edit) return;
    this.edit = toCaseForm(this.item);
    this.#baseline.reset();
    this.touched = false;
    this.refusal = null;
  }

  closeEdit() {
    if (this.saving) return;
    this.edit = null;
    this.refusal = null;
  }

  setEdit<K extends "concern" | "strengths" | "student_voice" | "family_input">(field: K, value: string) {
    if (!this.edit) return;
    this.edit = { ...this.edit, [field]: value };
    this.touched = true;
    this.refusal = null;
  }

  setEditAreas(areas: MtssArea[]) {
    if (!this.edit) return;
    this.edit = { ...this.edit, areas };
    this.touched = true;
    this.refusal = null;
  }

  async saveEdit() {
    if (!this.edit || !this.item) return;
    this.touched = true;
    if (!this.canSaveEdit) return;
    this.saving = true;
    const result = await updateMtssCase(this.item.id, caseUpdateBody(this.edit, this.item.version));
    if (await this.#result(result, MtssText.CASE_SAVED)) this.edit = null;
  }

  openLead() {
    if (!this.item?.can_manage) return;
    this.chosenLead = null;
    this.refusal = null;
    this.leadOpen = true;
    void this.leadPicker.clear();
  }

  closeLead() {
    if (this.saving) return;
    this.leadOpen = false;
    this.refusal = null;
  }

  chooseLead(person: MtssPerson) {
    this.chosenLead = person;
    this.refusal = null;
  }

  async saveLead() {
    if (!this.item || !this.chosenLead || !this.canSaveLead) return;
    this.saving = true;
    const result = await setMtssCaseLead(this.item.id, { lead_person_id: this.chosenLead.person_id, expected_version: this.item.version });
    if (await this.#result(result, MtssText.LEAD_SAVED)) this.leadOpen = false;
  }

  // The team may be set by a manager, or by the lead.
  openTeam() {
    if (!this.item) return;
    this.team = this.item.team.filter((member) => member.role === MtssTeamRole.MEMBER).map((member) => ({ person_id: member.person_id, name: member.name }));
    this.#teamBaseline.reset();
    this.refusal = null;
    this.teamOpen = true;
    void this.teamPicker.clear();
  }

  closeTeam() {
    if (this.saving) return;
    this.teamOpen = false;
    this.refusal = null;
  }

  addMember(person: MtssPerson) {
    if (!this.canAddMember || this.team.some((member) => member.person_id === person.person_id) || person.person_id === this.item?.lead.person_id) return;
    this.team = [...this.team, { person_id: person.person_id, name: person.name }];
    this.refusal = null;
  }

  removeMember(personId: string) {
    this.team = this.team.filter((member) => member.person_id !== personId);
    this.refusal = null;
  }

  async saveTeam() {
    if (!this.item || !this.canSaveTeam) return;
    this.saving = true;
    const result = await setMtssCaseTeam(this.item.id, { members: this.team.map((member) => member.person_id), expected_version: this.item.version });
    if (await this.#result(result, MtssText.TEAM_SAVED)) this.teamOpen = false;
  }
}
