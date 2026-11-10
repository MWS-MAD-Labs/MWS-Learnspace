// Same values as the PortalDay enum on the server: the family portal can be open on any day of the week.
export enum PortalDay {
  MONDAY = "MONDAY",
  TUESDAY = "TUESDAY",
  WEDNESDAY = "WEDNESDAY",
  THURSDAY = "THURSDAY",
  FRIDAY = "FRIDAY",
  SATURDAY = "SATURDAY",
  SUNDAY = "SUNDAY",
}

export const PORTAL_DAYS: readonly PortalDay[] = Object.values(PortalDay);
