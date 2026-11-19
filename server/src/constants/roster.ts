// The student list of a class and of MTSS: its status filter, its sort and its messages.
export enum StudentStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

export enum StudentSort {
  NIS = "nis",
}

export enum SortOrder {
  ASC = "asc",
  DESC = "desc",
}

export enum RosterErrorMessage {
  INVALID_GENDER = "Invalid gender",
  INVALID_STATUS = "Status must be ACTIVE or INACTIVE",
  INVALID_SORT = "Students can be sorted by nis only",
  INVALID_ORDER = "Order must be asc or desc",
  INVALID_PAGE = "Page must be a whole number of 1 or more",
  INVALID_PAGE_SIZE = "Page size is out of range",
}
