import { randomUUID } from "node:crypto";
import {
  addDays,
  createRng,
  dayWindow,
  localDate,
  MS_PER_DAY,
  MS_PER_MINUTE,
  monthOf,
  pick,
  pickWeighted,
  randomInt,
  valenciaHolidays,
  weekdayOf,
  yearOf,
  zonedInstant,
} from "./demo-calendar";
import {
  COLOR_TONES,
  DEMO_BUSINESS,
  DEMO_PRODUCTS,
  DEMO_SERVICES,
  DEMO_STAFF,
  FIRST_NAMES_GROOM,
  FIRST_NAMES_HAIR,
  NOTE_TEMPLATES,
  SURNAMES,
  type CustomerProfile,
  type DemoService,
  type DemoTagKey,
} from "./demo-content";

/**
 * Builds the demo business's history as plain rows, without touching the
 * database: six months of bookings up to `now`, three weeks of upcoming
 * ones, product sales, notes, tags, emails sent and closures. Everything is
 * driven by a seeded PRNG, so the same `now` always gives the same data.
 *
 * Patterns it reproduces, so Finanzas and the CRM have something to say:
 * - Season: busy May and June (weddings, communions), quieter July, the
 *   salon closed for two weeks in August, a strong September.
 * - Week and day: Friday and Saturday fill up, Tuesday is calm; peaks late
 *   morning and after 17:00.
 * - Customers come back on their own rhythm (every 3-5 weeks for grooming,
 *   5-9 for hair), mostly with the same person; some stop coming.
 * - About 6 % of past bookings cancelled and 3 % no-shows.
 * - Two services raised their price on 1 September (`priceAtBooking` keeps
 *   the old price on older bookings).
 */

export type BookingStatusValue = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

export interface DemoUserRow {
  id: string;
  name: string;
  phoneNumber: string;
  email: string | null;
  createdAt: Date;
  marketingConsent: boolean;
  marketingConsentAt: Date | null;
  marketingConsentSource: string | null;
}

export interface DemoBookingRow {
  id: string;
  userId: string;
  resourceKey: string;
  serviceKey: string;
  startTime: Date;
  endTime: Date;
  status: BookingStatusValue;
  priceAtBooking: number;
  createdAt: Date;
}

export interface DemoSaleRow {
  id: string;
  productKey: string;
  quantity: number;
  unitPrice: number;
  soldAt: Date;
  userId: string | null;
  bookingId: string | null;
  operatorKey: string;
  voidedAt: Date | null;
}

export interface DemoNoteRow {
  userId: string;
  operatorKey: string;
  body: string;
  createdAt: Date;
}

export interface DemoCommunicationRow {
  userId: string;
  bookingId: string;
  kind: "BOOKING_CONFIRMED" | "BOOKING_CANCELLED_BY_CUSTOMER";
  createdAt: Date;
}

export interface DemoTimeOffRow {
  resourceKey: string;
  startTime: Date;
  endTime: Date;
  reason: string;
}

export interface DemoClosure {
  startsOn: string;
  endsOn: string;
  label: string | null;
}

export interface DemoHistory {
  users: DemoUserRow[];
  bookings: DemoBookingRow[];
  sales: DemoSaleRow[];
  notes: DemoNoteRow[];
  userTags: Array<{ userId: string; tagKey: DemoTagKey }>;
  communications: DemoCommunicationRow[];
  timeOffs: DemoTimeOffRow[];
  closures: DemoClosure[];
  monthlyRevenueGoal: number;
}

interface SimCustomer {
  row: DemoUserRow;
  profile: CustomerProfile;
  preferredStaff: string | null;
  /** Hair customers who colour their hair: they book the long, expensive services and come back sooner. */
  colour: boolean;
  intervalDays: number;
  nextDue: number;
  lastDay: number | null;
  bookedDays: Set<number>;
}

const HISTORY_DAYS = 183;
const UPCOMING_DAYS = 21;
/** Customers the salon already had before the history starts. */
const EXISTING_CUSTOMERS = 600;

const MONTH_DEMAND: Record<number, number> = {
  1: 0.68, 2: 0.72, 3: 0.84, 4: 0.8, 5: 0.92, 6: 0.96, 7: 0.7, 8: 0.66, 9: 0.9, 10: 0.88, 11: 0.84, 12: 0.97,
};

const WEEKDAY_DEMAND: Record<string, number> = { tue: 0.7, wed: 0.78, thu: 0.9, fri: 1.0, sat: 1.06 };

/** Relative demand per hour of the day (local minutes after midnight). */
function hourDemand(minutes: number): number {
  if (minutes < 10 * 60) return 0.6;
  if (minutes < 13 * 60 + 30) return 1.0;
  if (minutes < 15 * 60 + 30) return 0.5;
  if (minutes < 17 * 60) return 0.75;
  if (minutes < 19 * 60 + 30) return 1.08;
  return 0.7;
}

/** How full the agenda already is for a day `daysAhead` in the future. */
function upcomingFill(daysAhead: number): number {
  if (daysAhead <= 0) return 1;
  if (daysAhead <= 2) return 0.86;
  return Math.max(0.07, 0.86 * Math.exp(-(daysAhead - 2) / 5.5));
}

/** Spanish mobile-looking numbers, invented and unique per run. */
function createPhoneFactory(rng: () => number): () => string {
  const used = new Set<string>();
  return () => {
    for (;;) {
      const phone = `+346${randomInt(rng, 10, 99)}${String(randomInt(rng, 0, 999_999)).padStart(6, "0")}`;
      if (!used.has(phone)) {
        used.add(phone);
        return phone;
      }
    }
  };
}

function slugifyName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
}

/**
 * Generates the whole history. `now` is the instant the demo is built; past
 * bookings end before it, upcoming ones start after it.
 */
export function buildDemoHistory(now: Date): DemoHistory {
  const rng = createRng(20261003);
  const tz = DEMO_BUSINESS.timezone;
  const today = localDate(now, tz);
  const firstDay = addDays(today, -HISTORY_DAYS);
  const lastDay = addDays(today, UPCOMING_DAYS);
  const todayIndex = HISTORY_DAYS;
  const dayAt = (index: number): string => addDays(firstDay, index);

  const closures = buildClosures(firstDay, lastDay);
  const closedDays = new Set<string>();
  for (const closure of closures) {
    for (let ymd = closure.startsOn; ymd <= closure.endsOn; ymd = addDays(ymd, 1)) {
      closedDays.add(ymd);
    }
  }
  const timeOffs = buildTimeOffs(firstDay, lastDay, today);

  const phone = createPhoneFactory(rng);
  const usedEmails = new Set<string>();
  const usedNames = new Set<string>();
  const customers: SimCustomer[] = [];

  const newCustomer = (profile: CustomerProfile, createdAt: Date, firstDue: number, staffKey: string | null, colourService = false): SimCustomer => {
    // Unique full names: two "Adrián Campos" in the same list read as generated data.
    let first = "";
    let surname = "";
    let name = "";
    do {
      first = pick(rng, profile === "groom" ? FIRST_NAMES_GROOM : FIRST_NAMES_HAIR);
      surname = pick(rng, SURNAMES);
      const second = pick(rng, SURNAMES.filter((item) => item !== surname));
      name = `${first} ${surname} ${second}`;
      if (rng() < 0.4 && !usedNames.has(`${first} ${surname}`)) name = `${first} ${surname}`;
    } while (usedNames.has(name));
    usedNames.add(name);
    let email: string | null = null;
    if (rng() < 0.78) {
      const base = slugifyName(`${first}.${surname}`);
      let candidate = `${base}@example.com`;
      for (let n = 2; usedEmails.has(candidate); n += 1) candidate = `${base}${n}@example.com`;
      usedEmails.add(candidate);
      email = candidate;
    }
    const consent = email !== null && rng() < 0.45;
    const colour = profile === "hair" && (colourService || rng() < 0.45);
    const interval =
      rng() < 0.2
        ? randomInt(rng, 70, 120) // occasional
        : colour
          ? randomInt(rng, 28, 45)
          : profile === "groom"
          ? randomInt(rng, 21, 38)
          : profile === "beauty"
            ? randomInt(rng, 21, 42)
            : randomInt(rng, 35, 63);
    const customer: SimCustomer = {
      row: {
        id: randomUUID(),
        name,
        phoneNumber: phone(),
        email,
        createdAt,
        marketingConsent: consent,
        marketingConsentAt: consent ? createdAt : null,
        marketingConsentSource: consent ? "PUBLIC_PORTAL" : null,
      },
      profile,
      preferredStaff: staffKey,
      colour,
      intervalDays: interval,
      nextDue: firstDue,
      lastDay: rng() < 0.16 ? randomInt(rng, 20, HISTORY_DAYS - 40) : null,
      bookedDays: new Set<number>(),
    };
    customers.push(customer);
    return customer;
  };

  const preferredFor = (profile: CustomerProfile): string | null => {
    if (profile === "groom") return rng() < 0.8 ? "marcos" : "nerea";
    if (profile === "hair") return rng() < 0.55 ? "lucia" : "nerea";
    return null;
  };

  for (let i = 0; i < EXISTING_CUSTOMERS; i += 1) {
    const profile: CustomerProfile = i % 10 < 5 ? "hair" : i % 10 < 8 ? "groom" : "beauty";
    const createdAt = zonedInstant(addDays(firstDay, -randomInt(rng, 20, 900)), randomInt(rng, 600, 1140), tz);
    const customer = newCustomer(profile, createdAt, 0, preferredFor(profile));
    customer.nextDue = randomInt(rng, 0, Math.min(customer.intervalDays, 60));
  }

  const servicesByKey = new Map(DEMO_SERVICES.map((service) => [service.key, service]));
  const priceChange = lastSeptemberFirst(today);
  const bookings: DemoBookingRow[] = [];

  for (let index = 0; index <= HISTORY_DAYS + UPCOMING_DAYS; index += 1) {
    const ymd = dayAt(index);
    const weekday = weekdayOf(ymd);
    if (closedDays.has(ymd) || DEMO_BUSINESS.businessHours[weekday] === null) continue;
    const daysAhead = index - todayIndex;
    const dayNoise = 0.9 + rng() * 0.2;
    const baseDemand = MONTH_DEMAND[monthOf(ymd)] * (WEEKDAY_DEMAND[weekday] ?? 0.8) * upcomingFill(daysAhead) * dayNoise;

    for (const staff of DEMO_STAFF) {
      const window = dayWindow(ymd, DEMO_BUSINESS.businessHours, staff.workingHours);
      if (window === null) continue;
      const dayStart = zonedInstant(ymd, 0, tz).getTime();
      const away = timeOffs.some(
        (off) => off.resourceKey === staff.key && off.startTime.getTime() < dayStart + MS_PER_DAY && off.endTime.getTime() > dayStart,
      );
      if (away) continue;

      const offered = DEMO_SERVICES.filter((service) => service.staff.includes(staff.key));
      let minute = window.open;
      while (minute < window.close) {
        if (rng() >= staff.load * baseDemand * hourDemand(minute) * 0.8) {
          minute += 15;
          continue;
        }
        const fitting = offered.filter((service) => minute + service.durationMin <= window.close);
        const service = pickWeighted(rng, fitting, (item) => item.weight * (item.season?.[monthOf(ymd)] ?? 1));
        if (service === null) break;

        const customer = chooseCustomer(customers, service, staff.key, index, rng) ??
          newCustomer(service.profile, new Date(0), index, service.profile === "beauty" ? null : staff.key, COLOUR_SERVICES.has(service.key));
        const startTime = zonedInstant(ymd, minute, tz);
        const endTime = new Date(startTime.getTime() + service.durationMin * MS_PER_MINUTE);
        const leadDays = service.profile === "groom" ? randomInt(rng, 0, 5) : randomInt(rng, 1, service.durationMin >= 90 ? 24 : 14);
        let createdAt = new Date(startTime.getTime() - leadDays * MS_PER_DAY - randomInt(rng, 30, 600) * MS_PER_MINUTE);
        if (createdAt.getTime() > now.getTime()) createdAt = new Date(now.getTime() - randomInt(rng, 10, 600) * MS_PER_MINUTE);
        if (customer.row.createdAt.getTime() === 0 || customer.row.createdAt.getTime() > createdAt.getTime()) {
          customer.row.createdAt = createdAt;
          if (customer.row.marketingConsent) customer.row.marketingConsentAt = createdAt;
        }

        const status = statusFor(startTime, endTime, createdAt, now, rng);
        const oldPrice = service.priceBeforeSeptember !== null && priceChange !== null && createdAt.getTime() < priceChange.getTime();
        bookings.push({
          id: randomUUID(),
          userId: customer.row.id,
          resourceKey: staff.key,
          serviceKey: service.key,
          startTime,
          endTime,
          status,
          priceAtBooking: oldPrice && service.priceBeforeSeptember !== null ? service.priceBeforeSeptember : service.price,
          createdAt,
        });
        customer.bookedDays.add(index);
        if (status !== "CANCELLED") {
          customer.nextDue = index + Math.round(customer.intervalDays * (0.8 + rng() * 0.45));
        }
        minute = Math.ceil((minute + service.durationMin) / 15) * 15 + (rng() < 0.25 ? 15 : 0);
      }
    }
  }

  const users = customers.filter((customer) => customer.bookedDays.size > 0).map((customer) => customer.row);
  const profileOf = new Map(customers.map((customer) => [customer.row.id, customer.profile]));
  const sales = buildSales(bookings, servicesByKey, profileOf, closedDays, firstDay, today, now, rng);
  const notes = buildNotes(bookings, profileOf, rng);
  const userTags = buildTags(bookings, users, rng, tz);
  const communications = buildCommunications(bookings, users, rng);
  const monthlyRevenueGoal = revenueGoal(bookings, today, tz);

  return { users, bookings, sales, notes, userTags, communications, timeOffs, closures, monthlyRevenueGoal };
}

const COLOUR_SERVICES = new Set(["color-raiz", "balayage", "queratina"]);

function chooseCustomer(
  customers: SimCustomer[],
  service: DemoService,
  staffKey: string,
  index: number,
  rng: () => number,
): SimCustomer | null {
  // Roughly one booking in twelve is a new customer, even when regulars are due.
  if (rng() < 0.08) return null;
  const due = customers.filter(
    (customer) =>
      customer.profile === service.profile &&
      (!COLOUR_SERVICES.has(service.key) || customer.colour) &&
      !customer.bookedDays.has(index) &&
      customer.nextDue <= index + 10 &&
      (customer.lastDay === null || index <= customer.lastDay) &&
      (customer.preferredStaff === null || customer.preferredStaff === staffKey || rng() < 0.12),
  );
  if (due.length === 0) return null;
  due.sort((a, b) => a.nextDue - b.nextDue);
  return due[Math.floor(rng() * Math.min(due.length, 4))];
}

function statusFor(startTime: Date, endTime: Date, createdAt: Date, now: Date, rng: () => number): BookingStatusValue {
  const roll = rng();
  if (endTime.getTime() <= now.getTime()) {
    if (roll < 0.06) return "CANCELLED";
    if (roll < 0.09) return "NO_SHOW";
    return "COMPLETED";
  }
  if (startTime.getTime() <= now.getTime()) return "CONFIRMED";
  if (roll < 0.03) return "CANCELLED";
  if (now.getTime() - createdAt.getTime() < 2 * MS_PER_DAY && roll < 0.12) return "PENDING";
  return "CONFIRMED";
}

/** 1 September at 00:00 UTC of the last September already started, or `null` if none is in reach. */
function lastSeptemberFirst(today: string): Date | null {
  const year = monthOf(today) >= 9 ? yearOf(today) : yearOf(today) - 1;
  return new Date(Date.UTC(year, 8, 1));
}

function buildClosures(firstDay: string, lastDay: string): DemoClosure[] {
  const until = addDays(lastDay, 90);
  const closures: DemoClosure[] = [];
  for (let year = yearOf(firstDay); year <= yearOf(until); year += 1) {
    const summer = { startsOn: `${year}-08-10`, endsOn: `${year}-08-23`, label: "Vacaciones de verano" };
    if (summer.endsOn >= firstDay && summer.startsOn <= until) closures.push(summer);
    for (const holiday of valenciaHolidays(year)) {
      const weekday = weekdayOf(holiday.date);
      const open = weekday !== "sun" && weekday !== "mon";
      const insideSummer = holiday.date >= summer.startsOn && holiday.date <= summer.endsOn;
      if (open && !insideSummer && holiday.date >= firstDay && holiday.date <= until) {
        closures.push({ startsOn: holiday.date, endsOn: holiday.date, label: `Festivo: ${holiday.label}` });
      }
    }
  }
  // Keep the most recent ones within the 24 the app stores; past ones are what Finanzas explains.
  closures.sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return closures.slice(-24);
}

function buildTimeOffs(firstDay: string, lastDay: string, today: string): DemoTimeOffRow[] {
  const tz = DEMO_BUSINESS.timezone;
  const rows: DemoTimeOffRow[] = [];
  const add = (resourceKey: string, from: string, to: string, reason: string): void => {
    if (to < firstDay || from > lastDay) return;
    rows.push({ resourceKey, startTime: zonedInstant(from, 0, tz), endTime: zonedInstant(addDays(to, 1), 0, tz), reason });
  };
  for (let year = yearOf(firstDay); year <= yearOf(lastDay); year += 1) {
    add("nerea", `${year}-07-14`, `${year}-07-25`, "Vacaciones");
    add("irene", `${year}-09-08`, `${year}-09-12`, "Vacaciones");
    add("marcos", `${year}-06-03`, `${year}-06-04`, "Asunto personal");
    add("cabina", `${year}-05-20`, `${year}-05-20`, "Revisión de la camilla y el vapor");
  }
  add("lucia", addDays(today, 16), addDays(today, 16), "Formación de color en Madrid");
  return rows;
}

function buildSales(
  bookings: DemoBookingRow[],
  services: Map<string, DemoService>,
  profileOf: Map<string, CustomerProfile>,
  closedDays: Set<string>,
  firstDay: string,
  today: string,
  now: Date,
  rng: () => number,
): DemoSaleRow[] {
  const tz = DEMO_BUSINESS.timezone;
  const sales: DemoSaleRow[] = [];
  const sell = (profile: CustomerProfile, soldAt: Date, userId: string | null, bookingId: string | null, operatorKey: string): void => {
    const product = pickWeighted(rng, DEMO_PRODUCTS.filter((item) => item.profiles.includes(profile)), (item) => item.weight);
    if (product === null) return;
    sales.push({
      id: randomUUID(),
      productKey: product.key,
      quantity: rng() < 0.1 ? 2 : 1,
      unitPrice: product.price,
      soldAt,
      userId,
      bookingId,
      operatorKey,
      voidedAt: rng() < 0.015 ? new Date(soldAt.getTime() + 20 * MS_PER_MINUTE) : null,
    });
  };

  for (const booking of bookings) {
    if (booking.status !== "COMPLETED") continue;
    const profile = profileOf.get(booking.userId) ?? "hair";
    const service = services.get(booking.serviceKey);
    const chance = service !== undefined && service.price >= 45 ? 0.3 : 0.16;
    if (rng() < chance) {
      // Lucía and Nerea record their own sales; Lucía records everyone else's at the till.
      const operatorKey = booking.resourceKey === "nerea" ? "nerea" : "lucia";
      sell(profile, booking.endTime, booking.userId, booking.id, operatorKey);
    }
  }

  // Walk-in sales without a booking or a known customer.
  for (let ymd = firstDay; ymd < today; ymd = addDays(ymd, 1)) {
    const weekday = weekdayOf(ymd);
    if (closedDays.has(ymd) || DEMO_BUSINESS.businessHours[weekday] === null) continue;
    if (rng() < 0.18) {
      const soldAt = zonedInstant(ymd, randomInt(rng, 600, 1140), tz);
      if (soldAt.getTime() < now.getTime()) sell(pick(rng, ["hair", "groom", "beauty"] as const), soldAt, null, null, "lucia");
    }
  }
  return sales;
}

function buildNotes(bookings: DemoBookingRow[], profileOf: Map<string, CustomerProfile>, rng: () => number): DemoNoteRow[] {
  const notes: DemoNoteRow[] = [];
  const byUser = new Map<string, DemoBookingRow[]>();
  for (const booking of bookings) {
    if (booking.status !== "COMPLETED") continue;
    const list = byUser.get(booking.userId) ?? [];
    list.push(booking);
    byUser.set(booking.userId, list);
  }
  for (const [userId, visits] of byUser) {
    if (visits.length < 2 || rng() >= 0.4) continue;
    const profile = profileOf.get(userId) ?? "hair";
    const templates = [...NOTE_TEMPLATES[profile]];
    const count = visits.length >= 4 && rng() < 0.45 ? 2 : 1;
    for (let n = 0; n < count && templates.length > 0; n += 1) {
      const template = templates.splice(Math.floor(rng() * templates.length), 1)[0];
      const visit = visits[Math.floor(rng() * visits.length)];
      notes.push({
        userId,
        operatorKey: visit.resourceKey === "nerea" ? "nerea" : "lucia",
        body: template.replace("{tone}", pick(rng, COLOR_TONES)),
        createdAt: new Date(visit.endTime.getTime() + randomInt(rng, 2, 40) * MS_PER_MINUTE),
      });
    }
  }
  return notes;
}

function buildTags(
  bookings: DemoBookingRow[],
  users: DemoUserRow[],
  rng: () => number,
  tz: string,
): Array<{ userId: string; tagKey: DemoTagKey }> {
  const spend = new Map<string, number>();
  const visits = new Map<string, DemoBookingRow[]>();
  for (const booking of bookings) {
    if (booking.status !== "COMPLETED") continue;
    spend.set(booking.userId, (spend.get(booking.userId) ?? 0) + booking.priceAtBooking);
    visits.set(booking.userId, [...(visits.get(booking.userId) ?? []), booking]);
  }
  const tags: Array<{ userId: string; tagKey: DemoTagKey }> = [];
  const add = (userId: string, tagKey: DemoTagKey): void => {
    if (!tags.some((tag) => tag.userId === userId && tag.tagKey === tagKey)) tags.push({ userId, tagKey });
  };

  [...spend.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .forEach(([userId]) => add(userId, "vip"));

  const brides = [...new Set(bookings.filter((booking) => booking.serviceKey === "recogido").map((booking) => booking.userId))];
  brides.slice(0, 4).forEach((userId) => add(userId, "novia"));

  for (const [userId, list] of visits) {
    if (list.length < 3) continue;
    const mornings = list.filter((booking) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(booking.startTime)) < 13);
    if (mornings.length / list.length >= 0.8 && rng() < 0.6) add(userId, "mananas");
  }

  for (const user of users) {
    const roll = rng();
    if (roll < 0.07) add(user.id, "recomendada");
    else if (roll < 0.1) add(user.id, "hueco");
  }
  return tags;
}

function buildCommunications(bookings: DemoBookingRow[], users: DemoUserRow[], rng: () => number): DemoCommunicationRow[] {
  const withEmail = new Set(users.filter((user) => user.email !== null).map((user) => user.id));
  const rows: DemoCommunicationRow[] = [];
  for (const booking of bookings) {
    // Only bookings that came through the public page send the customer an email.
    if (!withEmail.has(booking.userId) || booking.status === "PENDING" || rng() >= 0.55) continue;
    rows.push({
      userId: booking.userId,
      bookingId: booking.id,
      kind: "BOOKING_CONFIRMED",
      createdAt: new Date(booking.createdAt.getTime() + randomInt(rng, 5, 240) * MS_PER_MINUTE),
    });
    if (booking.status === "CANCELLED" && rng() < 0.6) {
      const cancelledAt = Math.min(booking.startTime.getTime() - 26 * 60 * MS_PER_MINUTE, booking.createdAt.getTime() + 2 * MS_PER_DAY);
      rows.push({
        userId: booking.userId,
        bookingId: booking.id,
        kind: "BOOKING_CANCELLED_BY_CUSTOMER",
        createdAt: new Date(Math.max(cancelledAt, booking.createdAt.getTime() + 60 * MS_PER_MINUTE)),
      });
    }
  }
  return rows;
}

/** A goal a little above the average of the last three full months, rounded to hundreds. */
function revenueGoal(bookings: DemoBookingRow[], today: string, tz: string): number {
  const months = new Map<string, number>();
  for (const booking of bookings) {
    if (booking.status !== "COMPLETED") continue;
    const month = localDate(booking.startTime, tz).slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + booking.priceAtBooking);
  }
  const current = today.slice(0, 7);
  const full = [...months.entries()].filter(([month]) => month < current).sort(([a], [b]) => b.localeCompare(a)).slice(0, 3);
  if (full.length === 0) return 9000;
  const average = full.reduce((sum, [, value]) => sum + value, 0) / full.length;
  return Math.round((average * 1.06) / 100) * 100;
}
