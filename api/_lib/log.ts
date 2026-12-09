/** Structured one-line logging. Never log user text (notes) or secrets. */
export function logEvent(event: string, data: Record<string, unknown>): void {
  console.log(JSON.stringify({ event, ts: new Date().toISOString(), ...data }));
}
