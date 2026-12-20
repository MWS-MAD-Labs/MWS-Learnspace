import {
  ClassReportErrorMessage,
  ReportScale,
} from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type {
  ClassReportSheetResponse,
  ReportObjective,
} from "../model/class-report-model";
import {
  classReportFileName,
  renderClassReportPdf,
} from "../utils/class-report-pdf";
import { fillTokens, monthLabel, tokenValues } from "../utils/narrative-tokens";
import { pdfHeaders } from "../utils/pdf-kit";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { ClassReportPhotoService } from "./class-report-photo-service";
import { StudentProfileService } from "./student-profile-service";
import { StudentReportService } from "./student-report-service";
import { SubjectScaleService } from "./subject-scale-service";
import { ClassNarrativeService } from "./class-narrative-service";

// One student for one month, whole, for the sheet and the PDF. The report of the month must exist; it is read, never made.
export class ClassReportSheetService {
  static async forStudent(
    classId: string,
    month: string,
    studentId: string,
    principal: AuthPrincipal,
  ): Promise<ClassReportSheetResponse> {
    // The access, and that the student is in the class and the report exists, are asked of the student's own report.
    await StudentReportService.get(classId, month, studentId, principal);
    const report = await prismaClient.classReport.findUnique({
      where: {
        class_id_kind_month: {
          kind: "MONTHLY",
          class_id: classId,
          month: new Date(`${month}-01T00:00:00.000Z`),
        },
      },
      select: { id: true },
    });
    if (!report)
      throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    const narrative = await prismaClient.classNarrative.findUnique({
      where: {
        class_id_kind_month: {
          kind: "MONTHLY",
          class_id: classId,
          month: new Date(`${month}-01T00:00:00.000Z`),
        },
      },
      select: { id: true, status: true, focus_general: true },
    });
    if (narrative)
      return ClassReportSheetService.buildPreview(
        report.id,
        studentId,
        narrative.id,
        narrative.focus_general,
        month,
      );
    return ClassReportSheetService.build(report.id, studentId);
  }

  // A staff-only view of the latest narrative. It is never used to create a guardian publication.
  static async buildPreview(
    reportId: string,
    studentId: string,
    narrativeId: string,
    focusGeneral: string,
    month: string,
  ): Promise<ClassReportSheetResponse> {
    const sheet = await ClassReportSheetService.build(reportId, studentId);
    const preview = await ClassNarrativeService.previewStudent(
      narrativeId,
      studentId,
      monthLabel(month),
      focusGeneral,
    );
    const objectives = new Map(
      preview.objectives.map((entry) => [entry.subject_id, entry.objectives]),
    );
    const levels = { ...preview.levels };
    const narrativeSubjects = await prismaClient.classNarrativeSubject.findMany({
      where: { narrative_id: narrativeId },
      select: { subject_id: true, objectives: true, objective_levels: true, grade_scopes: true },
    });
    const studentGrade = (await prismaClient.student.findUniqueOrThrow({ where: { id: studentId }, select: { grade_id: true } })).grade_id;
    for (const subject of narrativeSubjects) {
      const storedObjectives = subject.objectives as unknown as ReportObjective[];
      const gradeOverride = studentGrade && subject.grade_scopes && typeof subject.grade_scopes === "object" && !Array.isArray(subject.grade_scopes) && Object.prototype.hasOwnProperty.call(subject.grade_scopes, studentGrade);
      if (!gradeOverride && (objectives.get(subject.subject_id)?.length ?? 0) === 0 && storedObjectives.length > 0)
        objectives.set(subject.subject_id, storedObjectives);
      if (!gradeOverride && !levels[subject.subject_id]) {
        const marked: Record<string, number> = {};
        const storedLevels = subject.objective_levels as Record<string, Record<string, number>>;
        for (const objective of storedObjectives) {
          const level = storedLevels[objective.id]?.[studentId];
          if (typeof level === "number" && level >= 1) marked[objective.id] = level;
        }
        levels[subject.subject_id] = marked;
      }
    }
    // A Monthly report only carries Learning Objectives actually written in the Narrative. Class subjects with an empty objective list are setup options, not report content.
    const activeSubjectIds = new Set([...objectives].filter(([, rows]) => rows.length > 0).map(([subjectId]) => subjectId));
    const missingSubjectIds = [...objectives.keys()].filter(
      (subjectId) => !sheet.subjects.some((subject) => subject.subject.id === subjectId),
    );
    const missingSubjects =
      missingSubjectIds.length === 0
        ? []
        : await prismaClient.subject.findMany({
            where: { id: { in: missingSubjectIds } },
            select: { id: true, name: true },
          });
    const currentSubjects = await prismaClient.subject.findMany({
      where: { id: { in: [...activeSubjectIds] } },
      select: { id: true, name: true },
    });
    const currentNames = new Map(currentSubjects.map((subject) => [subject.id, subject.name]));
    const names = await SubjectScaleService.forReportId(reportId);
    const appended = missingSubjects.map((subject) => ({
      subject: { id: subject.id, name: subject.name },
      scale: ReportScale.EXPLORING,
      level_names: names[ReportScale.EXPLORING],
      focus: "",
      objectives: objectives.get(subject.id) ?? [],
      highlight: "",
      levels: levels[subject.id] ?? {},
    }));
    return {
      ...sheet,
      focus_general: preview.focus_general,
      ...(preview.summary.highlights !== undefined
        ? { highlights: preview.summary.highlights }
        : {}),
      ...(preview.summary.areas_of_growth !== undefined
        ? { areas_of_growth: preview.summary.areas_of_growth }
        : {}),
      ...(preview.summary.goals_next_month !== undefined
        ? { goals_next_month: preview.summary.goals_next_month }
        : {}),
      ...(preview.summary.classroom_support !== undefined
        ? { classroom_support: preview.summary.classroom_support }
        : {}),
      ...(preview.summary.parental_support !== undefined
        ? { parental_support: preview.summary.parental_support }
        : {}),
      ...(preview.summary.closing !== undefined
        ? { closing: preview.summary.closing }
        : {}),
      subjects: [
        ...sheet.subjects
          .filter((subject) => activeSubjectIds.has(subject.subject.id))
          .map((subject) => ({
            ...subject,
            subject: {
              ...subject.subject,
              name: currentNames.get(subject.subject.id) ?? subject.subject.name,
            },
            objectives: objectives.get(subject.subject.id) ?? [],
            levels: levels[subject.subject.id] ?? {},
          })),
        ...appended,
      ],
    };
  }

  // The sheet of a student made from what is kept, with no one asking: for the sheet that is read, and for the copy that is kept when the report is shared.
  static async build(
    reportId: string,
    studentId: string,
  ): Promise<ClassReportSheetResponse> {
    const report = await prismaClient.classReport.findUniqueOrThrow({
      where: { id: reportId },
      select: {
        month: true,
        status: true,
        focus_general: true,
        class: { select: { id: true, name: true } },
        subjects: {
          select: {
            subject_id: true,
            subject_name: true,
            scale: true,
            focus: true,
            objectives: true,
          },
        },
      },
    });
    const student = await prismaClient.student.findUniqueOrThrow({
      where: { id: studentId },
      select: { id: true, full_name: true, nick_name: true, gender: true },
    });
    const row = await prismaClient.studentReport.findUnique({
      where: {
        report_id_student_id: { report_id: reportId, student_id: studentId },
      },
      select: {
        highlights: true,
        areas_of_growth: true,
        goals_next_month: true,
        classroom_support: true,
        parental_support: true,
        closing: true,
        subjects: {
            select: { subject_id: true, highlight: true, focus: true, objectives: true, levels: true },
        },
        photos: {
          orderBy: [{ is_main: "desc" }, { created_at: "asc" }],
          select: { id: true, original_name: true, is_main: true },
        },
      },
    });
    const names = await SubjectScaleService.forReportId(reportId);
    const subjects = report.subjects
      .map((section) => {
        const own = row?.subjects.find(
          (entry) => entry.subject_id === section.subject_id,
        );
        return {
          subject: { id: section.subject_id, name: section.subject_name },
          scale: section.scale,
          level_names: names[section.scale],
          focus: own?.focus || section.focus,
          objectives: (own?.objectives ?? section.objectives) as unknown as ReportObjective[],
          highlight: own?.highlight ?? "",
          levels: (own?.levels ?? {}) as Record<string, number>,
        };
      })
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
    const found = await StudentProfileService.of(report.class.id, studentId);
    const month = report.month.toISOString().slice(0, 7);
    // The learning focus is one text for the class; the words in it that change for each student are put in for this one.
    const focus = report.focus_general.includes("{")
      ? fillTokens(
          report.focus_general,
          tokenValues(
            {
              full_name: student.full_name,
              class_label: (await reportSheetMeta(prismaClient, studentId))
                .class_label,
            },
            await reportPeople(prismaClient, studentId),
            monthLabel(month),
          ),
        )
      : report.focus_general;
    return {
      student,
      class: report.class,
      ...(found ? { profile: found.profile } : {}),
      month,
      status: report.status,
      focus_general: focus,
      subjects,
      highlights: row?.highlights ?? "",
      areas_of_growth: row?.areas_of_growth ?? "",
      goals_next_month: row?.goals_next_month ?? "",
      classroom_support: row?.classroom_support ?? "",
      parental_support: row?.parental_support ?? "",
      closing: row?.closing ?? "",
      photos: (row?.photos ?? []).map((photo) => ({
        id: photo.id,
        name: photo.original_name,
        is_main: photo.is_main,
      })),
    };
  }

  // The download of the sheet: a file to keep, never shown in a page, and kept by no cache.
  static async pdf(
    classId: string,
    month: string,
    studentId: string,
    principal: AuthPrincipal,
  ): Promise<{ bytes: Uint8Array; headers: Record<string, string> }> {
    const sheet = await ClassReportSheetService.forStudent(
      classId,
      month,
      studentId,
      principal,
    );
    return {
      bytes: await renderClassReportPdf(
        sheet,
        await ClassReportPhotoService.forPdf(sheet),
      ),
      headers: pdfHeaders(classReportFileName(sheet)),
    };
  }
}
