/** Small date helpers shared by schemas, validators and the offline planner. */

/** Today as YYYY-MM-DD, UTC. */
export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Shift a YYYY-MM-DD date by whole days, staying in UTC. */
export function shiftDate(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Earliest event date the API accepts. The client checks against its local
 * "today", which for users east of UTC can be a day ahead of UTC; accepting
 * UTC yesterday keeps the server from rejecting a date the client allowed.
 */
export function minEventDateStr(): string {
  return shiftDate(todayStr(), -1);
}
