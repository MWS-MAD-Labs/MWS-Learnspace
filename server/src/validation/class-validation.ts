import { z } from "zod";
import { AcademicErrorMessage } from "../constants/academic";

export class ClassValidation {
  static readonly CLASS_PARAMS = z.object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID) }).strict();
  static readonly CLASS_QUERY = z
    .object({ academic_year_id: z.uuid(AcademicErrorMessage.INVALID_ACADEMIC_YEAR_ID).optional() })
    .strict();
}

export type ClassParams = z.infer<typeof ClassValidation.CLASS_PARAMS>;
export type ClassQuery = z.infer<typeof ClassValidation.CLASS_QUERY>;
