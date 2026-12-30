// The words of the IEP of a semester on paper, as the sheet on screen has them.
export enum IepProgramPdfText {
  TITLE = "Individualized Education Program",
  STUDENT_NAME = "Student's Name",
  NIS = "NIS",
  SEMESTER = "Semester",
  PERIOD = "Period",
  STATUS = "Status",
  APPROVED_BY = "Approved By",
  GENDER = "Gender",
  UNIT = "Unit",
  BIRTH_DATE = "Date of Birth",
  PARENTS = "Parents",
  ADDRESS = "Address",
  PHONE = "Phone",
  NEED_BASIS = "Why the student needs an IEP",
  PLACEMENT = "Current Placement",
  ROLE = "Role",
  NAME = "Name",
  ASSESSMENTS = "Assessments and Monitoring Used",
  STRENGTHS = "Strengths",
  NEEDS = "Needs",
  IMPACT = "Impact on Learning",
  SUBJECT = "Subject",
  ACADEMIC = "A. Academic",
  NON_ACADEMIC = "B. Non-academic",
  SERVICE = "Service",
  ACCOMMODATIONS = "Accommodations",
  DURATION = "Duration",
  FREQUENCY = "Frequency",
  LOCATION = "Location",
  INSTRUCTIONAL = "Instructional",
  ENVIRONMENT = "Environment",
  ASSESSMENT = "Assessment",
  LONG_GOAL = "Long Term Goal",
  LEARNING = "Learning Expectations",
  LEARNING_STRATEGIES = "Learning Strategies",
  ASSESSMENT_METHODS = "Assessment Methods",
  DAYS = "Days",
  MODIFICATION = "Modification",
  ACCOMMODATION = "Accommodation",
  OPTION = "Option",
  FOCUS = "Focus of the Session",
  AS_STATED = "As stated in Services",
  AS_TIMETABLE = "As in the school timetable",
  METHODS = "Evaluation Methods",
  OTHER = "Other Evidence",
  COMMUNICATION = "How Parents Are Told",
  DECISION = "Decision",
  FULL_NAME = "Full Name",
  DATE = "Date",
  PARENT = "Parent or Guardian",
  COORDINATOR = "Head of SE Teachers",
  NONE = "-",
  FOOTER = "Confidential: written for the family of",
}

export const IEP_PROGRAM_SECTION_TITLE = {
  IDENTITY: "Student Identity",
  TEAM: "IEP Team",
  PERFORMANCE: "Performance Areas",
  SERVICES: "Services, Modifications and Accommodations",
  GOALS: "Annual Goals",
  SCHEDULE: "Service Schedule",
  MEASURES: "Measuring Progress",
  HOME: "Partnership and Support at Home",
  CONSENT: "Parent Consent",
} as const;

export const IEP_PROGRAM_NEED_BASIS_LABEL = {
  IDENTIFIED: "Identified by the Resource Center team as a student with special needs",
  NOT_FORMAL: "Not formally identified, but needs a special program or service, including modification or accommodation",
} as const;

export const IEP_PROGRAM_TEAM_ROLE_LABEL = {
  PRINCIPAL: "Principal",
  CLASS_TEACHER: "Class Teacher",
  SE_TEACHER: "SE Teacher",
  SE_HEAD: "Head of SE Teachers",
  PARENT: "Parent",
} as const;

export const IEP_PROGRAM_CONSENT_LABEL = { AGREE: "Agrees with the IEP", DISAGREE: "Does not agree with the IEP" } as const;
export const IEP_PROGRAM_STATUS_LABEL = { DRAFT: "Draft", IN_REVIEW: "In Review", APPROVED: "Approved" } as const;
export const IEP_PROGRAM_RELATION_LABEL = { FATHER: "Father", MOTHER: "Mother", GUARDIAN: "Guardian" } as const;
export const IEP_PROGRAM_GENDER_LABEL = { MALE: "Male", FEMALE: "Female" } as const;
export const IEP_PROGRAM_WEEKDAY_LABEL = { MONDAY: "Monday", TUESDAY: "Tuesday", WEDNESDAY: "Wednesday", THURSDAY: "Thursday", FRIDAY: "Friday", SATURDAY: "Saturday", SUNDAY: "Sunday" } as const;
export const IEP_PROGRAM_UNIT_WORDS = { MINUTES: ["minute", "minutes"], HOURS: ["hour", "hours"], DAYS: ["day", "days"] } as const;
export const IEP_PROGRAM_PERIOD_WORDS = { DAY: ["day", "days"], WEEK: ["week", "weeks"], MONTH: ["month", "months"] } as const;
