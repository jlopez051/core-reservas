/**
 * Pure helpers of the Panel cover (`components/dashboard/panel-cover.tsx`, Hito 21a), tested in
 * `lib/panel-cover.test.ts`.
 */

/**
 * Up to two initials of the business name, for the logo tile when there is no logo.
 *
 * @param name the tenant's name
 * @returns e.g. "EL" for "Estudio Lumbre", "?" for an empty name
 */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[1][0]}`;
  return letters.toLocaleUpperCase("es-ES");
}

/** Current hour (0-23) in the tenant's time zone (the browser's when `undefined`). */
export function currentHour(timeZone: string | undefined): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(new Date()));
}

/**
 * Greeting for the hour of the day, as said in Spain: "Buenos días" until 13:59 (lunch time), "Buenas tardes"
 * until 20:59, "Buenas noches" after that and before 6:00.
 *
 * @param hour 0-23
 * @returns the greeting
 */
export function greeting(hour: number): string {
  if (hour >= 6 && hour < 14) return "Buenos días";
  if (hour >= 14 && hour < 21) return "Buenas tardes";
  return "Buenas noches";
}
