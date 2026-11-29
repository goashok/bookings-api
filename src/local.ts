// Runs the API on this machine with nothing else: PGlite in memory instead of PostgreSQL, with a
// few venues and bookings for the guest sam@example.com. For trying a front end against it, and
// for tests that need the API running. `npm run dev:local`; PORT (3000) and HOST (127.0.0.1).
// Everything is gone when it stops. `POST /__local/reset` puts the sample data back, for a test
// that starts from it; only this local server has that route.

import { PGlite } from '@electric-sql/pglite';
import { buildApp } from './app.ts';
import { migrate } from './migrate.ts';
import { pglite } from './pglite.ts';

const db = pglite(new PGlite());
await migrate(db);
const app = buildApp({ db, logger: true });
app.post('/__local/reset', async (_req, reply) => {
  await db.query('TRUNCATE bookings, resources, venues');
  await seed();
  return reply.code(204).send();
});
await seed();
await app.listen({ port: Number(process.env.PORT ?? 3000), host: process.env.HOST ?? '127.0.0.1' });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void app.close().then(() => db.close()).then(() => process.exit(0)));
}

/** Two venues, and three upcoming bookings for sam@example.com: tomorrow, in two days, next week. */
async function seed(): Promise<void> {
  const post = async (url: string, body: Record<string, unknown>) => {
    const res = await app.inject({ method: 'POST', url, payload: body });
    if (res.statusCode >= 300) throw new Error(`seeding: POST ${url} answered ${res.statusCode}: ${res.body}`);
    return res.json() as { id: string };
  };
  const zone = 'Europe/London';
  const bistro = await post('/venues', { name: 'The Corner Bistro', timeZone: zone, opensAt: '12:00', closesAt: '23:00' });
  const table4 = await post(`/venues/${bistro.id}/resources`, { name: 'Table 4', capacity: 4 });
  const table9 = await post(`/venues/${bistro.id}/resources`, { name: 'Table 9', capacity: 4 });
  const tennis = await post('/venues', { name: 'Riverside Tennis', timeZone: zone, opensAt: '07:00', closesAt: '22:00' });
  const court2 = await post(`/venues/${tennis.id}/resources`, { name: 'Court 2', capacity: 4 });
  const guest = { guestName: 'Sam Ortiz', guestEmail: 'sam@example.com' };
  await post('/bookings', { ...guest, resourceId: table4.id, partySize: 2, startsAt: localTime(1, '19:00', zone), endsAt: localTime(1, '21:00', zone) });
  await post('/bookings', { ...guest, resourceId: table9.id, partySize: 4, startsAt: localTime(2, '19:00', zone), endsAt: localTime(2, '21:00', zone) });
  await post('/bookings', { ...guest, resourceId: court2.id, partySize: 2, startsAt: localTime(7, '10:00', zone), endsAt: localTime(7, '11:00', zone) });
}

/** `hhmm` on the day `days` from today, in `zone`, as a UTC timestamp. */
function localTime(days: number, hhmm: string, zone: string): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + days * 86_400_000));
  const guess = Date.parse(`${day}T${hhmm}:00Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const shown = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
  return new Date(guess - (shown - guess)).toISOString();
}
