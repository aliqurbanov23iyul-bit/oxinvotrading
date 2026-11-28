export interface EconomicEvent {
  title: string;
  startsAt: string;
  source: 'U.S. Bureau of Labor Statistics';
}

const eastCoastTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', timeZoneName: 'longOffset' });

function parseEventTime(value: string, eastern: boolean) {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(value);
  if (!match || (!match[7] && !eastern)) return Number.NaN;
  const [, year, month, day, hour, minute, second, utc] = match;
  const timestamp = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  if (!Number.isFinite(timestamp) || utc) return timestamp;
  const offset = eastCoastTime.formatToParts(timestamp).find((part) => part.type === 'timeZoneName')?.value.slice(3);
  return offset ? Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`) : Number.NaN;
}

export function parseEconomicCalendar(calendar: string, now = Date.now()): EconomicEvent[] {
  const unfolded = calendar.replace(/\r?\n[ \t]/g, '');
  return [...unfolded.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)].flatMap(([, event]) => {
    const title = event.match(/^SUMMARY(?:;[^:\r\n]*)?:([^\r\n]+)/m)?.[1].trim();
    const start = event.match(/^DTSTART(?:;TZID=([^:\r\n]+))?:([^\r\n]+)/m);
    if (!title || !start) return [];
    const startsAt = parseEventTime(start[2], start[1] === 'America/New_York' || unfolded.includes('X-WR-TIMEZONE:America/New_York'));
    if (!Number.isFinite(startsAt) || startsAt < now || startsAt > now + 30 * 24 * 60 * 60 * 1000) return [];
    return [{ title: title.replace(/\\([,;])/g, '$1'), startsAt: new Date(startsAt).toISOString(),
      source: 'U.S. Bureau of Labor Statistics' as const }];
  }).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 10);
}

export async function fetchEconomicCalendar() {
  const response = await fetch('https://www.bls.gov/schedule/news_release/bls.ics', {
    signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'OXINVO-NewsScanner/1.0' },
  });
  if (!response.ok) throw new Error('BLS calendar HTTP ' + response.status);
  const text = await response.text();
  if (!text.startsWith('BEGIN:VCALENDAR')) throw new Error('BLS calendar format invalid');
  return parseEconomicCalendar(text);
}
