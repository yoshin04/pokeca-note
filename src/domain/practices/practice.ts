import { DomainViolation } from "../shared/rule-violation";
export type CalendarDisclosure = {
  id: string;
  location: string;
  starts: string;
  ends: string;
};
/** Calendar sharing excludes the private theme, document text and participants. */
export function calendarDisclosure(p: CalendarDisclosure): CalendarDisclosure {
  return { id: p.id, location: p.location, starts: p.starts, ends: p.ends };
}
export function assertPracticeRange(starts: string, ends: string) {
  const start = Date.parse(starts),
    end = Date.parse(ends);
  if (!Number.isFinite(start) || !Number.isFinite(end))
    throw new DomainViolation("practice.invalid-time");
  if (end <= start) throw new DomainViolation("practice.time-order");
}
