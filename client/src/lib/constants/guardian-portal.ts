// Same values as PeriodState on the server: where today stands against an access period.
export enum PortalPeriodState {
  UPCOMING = "UPCOMING",
  OPEN = "OPEN",
  CLOSED = "CLOSED",
}

// Same values as GuardianAccessMode on the server: open whenever it is switched on, or only in its periods.
export enum GuardianAccessMode {
  ALWAYS = "ALWAYS",
  PERIODS = "PERIODS",
}
