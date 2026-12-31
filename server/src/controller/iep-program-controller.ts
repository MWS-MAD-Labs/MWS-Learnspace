import type { Context } from "hono";
import type { ZodType } from "zod";
import type { IepProgramSection } from "../constants/iep-program";
import { IEP_PROGRAM_SECTION_SCHEMAS, IepProgramValidation, type IepProgramSections } from "../validation/iep-program-validation";
import { IepValidation } from "../validation/iep-validation";
import { Validation } from "../validation/validation";
import { IepCatalogService } from "../service/iep-catalog-service";
import { IepProgramNoteService } from "../service/iep-program-note-service";
import { IepProgramService } from "../service/iep-program-service";
import { iepProgramFileName, renderIepProgramPdf } from "../utils/iep-program-pdf";
import { pdfHeaders } from "../utils/pdf-kit";
import type { AuthVariables } from "../type/hono-context";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => null);

export class IepProgramController {
  static async list(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepProgramService.list(params.id, c.get("principal")) });
  }

  static async create(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepProgramValidation.CREATE, await body(c));
    return c.json({ data: await IepProgramService.create(params.id, request, c.get("principal")) }, 201);
  }

  static async get(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepProgramService.get(params.id, c.get("principal")) });
  }

  // The IEP as a PDF to keep: the same words as the sheet, never shown in a page.
  static async pdf(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const program = await IepProgramService.get(params.id, c.get("principal"));
    const bytes = await renderIepProgramPdf(program);
    return c.body(bytes as Uint8Array<ArrayBuffer>, 200, pdfHeaders(iepProgramFileName(program)));
  }

  static async saveSection(c: Ctx) {
    const params = Validation.validate(IepProgramValidation.SECTION_PARAMS, c.req.param());
    const request = Validation.validate(IepProgramValidation.SAVE, await body(c));
    // Each section has its own shape; the one the address names checks the data.
    const data = Validation.validate(IEP_PROGRAM_SECTION_SCHEMAS[params.section] as ZodType<IepProgramSections[IepProgramSection]>, request.data);
    return c.json({ data: await IepProgramService.saveSection(params.id, params.section, data, request.expected_version, c.get("principal")) });
  }

  static async command(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepProgramValidation.COMMAND, await body(c));
    return c.json({ data: await IepProgramService.command(params.id, request, c.get("principal")) });
  }

  static async addNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepProgramValidation.NOTE, await body(c));
    return c.json({ data: await IepProgramNoteService.add(params.id, request, c.get("principal")) }, 201);
  }

  static async editNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepProgramValidation.NOTE_TEXT, await body(c));
    return c.json({ data: await IepProgramNoteService.edit(params.id, request.text, c.get("principal")) });
  }

  static async askNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepProgramValidation.NOTE_TEXT, await body(c));
    return c.json({ data: await IepProgramNoteService.ask(params.id, request.text, c.get("principal")) });
  }

  static async closeNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepProgramNoteService.close(params.id, c.get("principal")) });
  }

  static async resolveNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepProgramNoteService.resolve(params.id, c.get("principal")) });
  }

  static async withdrawNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepProgramNoteService.withdraw(params.id, c.get("principal")) });
  }

  static async catalog(c: Ctx) {
    const query = Validation.validate(IepProgramValidation.CATALOG_QUERY, c.req.query());
    return c.json({ data: await IepCatalogService.list(query) });
  }

  static async createCatalogItem(c: Ctx) {
    const request = Validation.validate(IepProgramValidation.CATALOG_CREATE, await body(c));
    return c.json({ data: await IepCatalogService.create(request, c.get("principal")) }, 201);
  }

  static async updateCatalogItem(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepProgramValidation.CATALOG_UPDATE, await body(c));
    return c.json({ data: await IepCatalogService.update(params.id, request) });
  }

  static async setCatalogItemActive(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepProgramValidation.CATALOG_ACTIVE, await body(c));
    return c.json({ data: await IepCatalogService.setActive(params.id, request) });
  }
}
