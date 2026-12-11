export enum ButtonVariant {
  DEFAULT = "default",
  OUTLINE = "outline",
  GHOST = "ghost",
  // Text in the colour of the brand, for the actions in a row of a list (Compare, Restore).
  LINK = "link",
}

export enum ButtonType {
  BUTTON = "button",
  SUBMIT = "submit",
}

export enum ButtonSize {
  DEFAULT = "default-size",
  COMPACT = "compact",
}

export enum SwitchSize {
  DEFAULT = "default-size",
  COMPACT = "compact",
}

export enum IconButtonSize {
  DEFAULT = "default-size",
  COMPACT = "compact",
}

export enum SpinnerSize {
  SM = "sm",
  MD = "md",
}

export enum ToastType {
  SUCCESS = "success",
  ERROR = "error",
  INFO = "info",
}

export const TOAST_DURATION_MS: Record<ToastType, number> = {
  [ToastType.SUCCESS]: 4000,
  [ToastType.ERROR]: 4000,
  [ToastType.INFO]: 6000,
};

export const TOAST_MAX_VISIBLE = 3;

// Mobile is below TABLET. Keep in sync with styles/_breakpoints.scss.
export enum Breakpoint {
  TABLET = 768,
  DESKTOP = 1024,
}

// Keys of what the browser remembers for the person between visits.
export enum StorageKey {
  SIDEBAR_COLLAPSED = "learnspace.sidebar-collapsed",
}

export enum KeyboardKey {
  ARROW_DOWN = "ArrowDown",
  ARROW_UP = "ArrowUp",
  ENTER = "Enter",
  SPACE = " ",
  ESCAPE = "Escape",
  HOME = "Home",
  END = "End",
}

export enum TableAlignment {
  LEFT = "left",
  CENTER = "center",
  RIGHT = "right",
}

export enum EmptyStateVariant {
  DEFAULT = "default",
  FILTER = "filter",
  SUCCESS = "success",
  SCHEDULE = "schedule",
}

export enum BadgeTone {
  NEUTRAL = "neutral",
  PRIMARY = "primary",
  INFO = "info",
  SUCCESS = "success",
  WARNING = "warning",
  DANGER = "danger",
  // The gold of the brand, for something reached or new. Never for a warning.
  ACCENT = "accent",
}

export type TableColumn = {
  key: string;
  label: string;
  sortable?: boolean;
  align?: TableAlignment;
  // A fixed width for a column that only holds a control, such as a checkbox.
  width?: string;
  sublabel?: string;
  accessibleLabel?: string;
};

export enum InputType {
  TEXT = "text",
  SEARCH = "search",
  DATE = "date",
  TIME = "time",
  NUMBER = "number",
}

export enum SortDirection {
  ASC = "ascending",
  DESC = "descending",
}

// Strings, because Select works with string values.
export enum PageSize {
  SMALL = "10",
  MEDIUM = "30",
  LARGE = "50",
  EXTRA_LARGE = "100",
}

export const DEFAULT_PAGE_SIZE = PageSize.SMALL;

export enum HttpMethod {
  GET = "GET",
  POST = "POST",
  PUT = "PUT",
  DELETE = "DELETE",
}

export enum HttpStatus {
  OK = 200,
  UNAUTHORIZED = 401,
  FORBIDDEN = 403,
  NOT_FOUND = 404,
  BAD_REQUEST = 400,
  CONFLICT = 409,
  CREATED = 201,
  PAYLOAD_TOO_LARGE = 413,
}

// The shade of a level in a LevelDistribution bar: the lowest level lightest, the highest burgundy.
export enum LevelTone {
  LOW = "low",
  MID = "mid",
  HIGH = "high",
}

// How a Panel names itself: as a section of the page (h2, 18px) or as a part of a section (h3, 14px).
export enum PanelHeading {
  SECTION = "section",
  PART = "part",
}

// Where a step of a StepList stands: done, the one now, or still ahead.
export enum StepState {
  DONE = "done",
  CURRENT = "current",
  OPEN = "open",
  // A step that went wrong, or only partly right: the dot and its line take the colour.
  DANGER = "danger",
  WARNING = "warning",
}
