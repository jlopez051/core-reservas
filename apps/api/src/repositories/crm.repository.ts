import { randomUUID } from "node:crypto";
import type { BookingStatus, CommunicationChannel, CommunicationKind, CommunicationStatus } from "@prisma/client";
import type { CrmTagColorKey } from "@core-reservas/types";
import { prisma } from "./prisma-client";
import type { CrmBookingRecord, CrmCustomerRecord } from "../validation/crm.rules";

/**
 * Read-only data access for the CRM (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md`).
 * The only module allowed to import `@prisma/client` for the CRM —
 * `services/crm.service.ts` depends on this, never on Prisma directly
 * (see `src/repositories/README.md`).
 *
 * Same "fetch every row of the tenant once, compute in plain JS" approach as
 * `finance-analytics.repository.ts`: segments like VIP need the whole
 * customer base anyway, and SMB volumes make this cheap. Declared as a
 * scaling limit in `20a` §2.6 (a very large tenant would need SQL-side
 * aggregation and pagination).
 *
 * `price` is converted from `Decimal` to `number` here, once (display
 * aggregate, not a ledger — same tradeoff as Finanzas).
 */
/** A tag of the tenant's catalog plus how many customers carry it. */
export interface CrmTagRecord {
  id: string;
  name: string;
  colorKey: CrmTagColorKey;
  userCount: number;
}

export interface CrmUserTagLink {
  userId: string;
  tagId: string;
}

export interface CrmNoteRecord {
  id: string;
  userId: string;
  operatorId: string;
  /** Author's login email (an Operator, not an end customer). */
  operatorEmail: string;
  body: string;
  createdAt: Date;
}

export interface CrmCommunicationRecord {
  id: string;
  bookingId: string | null;
  kind: CommunicationKind;
  status: CommunicationStatus;
  /** WhatsApp fase 1: email or WhatsApp. */
  channel: CommunicationChannel;
  createdAt: Date;
}

/** Values written over an erased customer (Hito 20f, A4). The phone keeps a
 * unique placeholder because `(tenantId, phoneNumber)` is a unique index. */
export const ANONYMIZED_USER_NAME = "Cliente eliminado";
export const ANONYMIZED_PHONE_PREFIX = "anon-";

/** Hard cap on the communications shown in a customer profile. */
const PROFILE_COMMUNICATIONS_LIMIT = 50;

const customerSelect = {
  id: true,
  name: true,
  phoneNumber: true,
  email: true,
  createdAt: true,
  marketingConsent: true,
  marketingConsentAt: true,
  whatsappOptInAt: true,
  whatsappOptOutAt: true,
  anonymizedAt: true,
} as const;

const noteSelect = {
  id: true,
  userId: true,
  operatorId: true,
  body: true,
  createdAt: true,
  operator: { select: { email: true } },
} as const;

function toNoteRecord(row: {
  id: string;
  userId: string;
  operatorId: string;
  body: string;
  createdAt: Date;
  operator: { email: string };
}): CrmNoteRecord {
  return {
    id: row.id,
    userId: row.userId,
    operatorId: row.operatorId,
    operatorEmail: row.operator.email,
    body: row.body,
    createdAt: row.createdAt,
  };
}

export const crmRepository = {
  async findCustomers(tenantId: string): Promise<CrmCustomerRecord[]> {
    return prisma.user.findMany({
      where: { tenantId },
      select: customerSelect,
    });
  },

  async findCustomerById(tenantId: string, id: string): Promise<CrmCustomerRecord | null> {
    return prisma.user.findFirst({
      where: { id, tenantId },
      select: customerSelect,
    });
  },

  async findBookings(tenantId: string): Promise<CrmBookingRecord[]> {
    const rows = await prisma.booking.findMany({
      where: { tenantId },
      select: {
        id: true,
        userId: true,
        serviceId: true,
        resourceId: true,
        status: true,
        startTime: true,
        endTime: true,
        contactName: true,
        createdAt: true,
        updatedAt: true,
        priceAtBooking: true,
        service: { select: { name: true, price: true } },
        resource: { select: { name: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      serviceId: row.serviceId,
      serviceName: row.service.name,
      resourceId: row.resourceId,
      resourceName: row.resource.name,
      status: row.status as BookingStatus,
      startTime: row.startTime,
      endTime: row.endTime,
      // Same rule as Finanzas (`resolveBookingPrice`, Hito 20c): the price
      // frozen at booking time, or the current one for older rows.
      price: Number(row.priceAtBooking ?? row.service.price),
      contactName: row.contactName,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  },

  // --- Tags (Hito 20, parte B) ---------------------------------------------

  async findTags(tenantId: string): Promise<CrmTagRecord[]> {
    const rows = await prisma.tag.findMany({
      where: { tenantId },
      select: { id: true, name: true, colorKey: true, _count: { select: { users: true } } },
      orderBy: { name: "asc" },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      colorKey: r.colorKey as CrmTagColorKey,
      userCount: r._count.users,
    }));
  },

  async findTagById(tenantId: string, id: string): Promise<CrmTagRecord | null> {
    const row = await prisma.tag.findFirst({
      where: { id, tenantId },
      select: { id: true, name: true, colorKey: true, _count: { select: { users: true } } },
    });
    return row ? { id: row.id, name: row.name, colorKey: row.colorKey as CrmTagColorKey, userCount: row._count.users } : null;
  },

  /** Case-insensitive name lookup, so "VIP" and "vip" can't coexist. */
  async findTagByName(tenantId: string, name: string): Promise<{ id: string } | null> {
    return prisma.tag.findFirst({
      where: { tenantId, name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
  },

  countTags(tenantId: string): Promise<number> {
    return prisma.tag.count({ where: { tenantId } });
  },

  async createTag(tenantId: string, name: string, colorKey: CrmTagColorKey): Promise<CrmTagRecord> {
    const row = await prisma.tag.create({ data: { tenantId, name, colorKey }, select: { id: true } });
    return { id: row.id, name, colorKey, userCount: 0 };
  },

  async updateTag(tenantId: string, id: string, data: { name?: string; colorKey?: CrmTagColorKey }): Promise<void> {
    await prisma.tag.update({ where: { id, tenantId }, data });
  },

  /** Deletes the tag; its `UserTag` rows go with it (`onDelete: Cascade`). */
  async deleteTag(tenantId: string, id: string): Promise<void> {
    await prisma.tag.delete({ where: { id, tenantId } });
  },

  /** Every customer-tag link of the tenant (scoped through `Tag.tenantId`). */
  findUserTagLinks(tenantId: string): Promise<CrmUserTagLink[]> {
    return prisma.userTag.findMany({ where: { tag: { tenantId } }, select: { userId: true, tagId: true } });
  },

  /** Idempotent: assigning an already-assigned tag is a no-op. */
  async assignTag(userId: string, tagId: string): Promise<void> {
    await prisma.userTag.upsert({
      where: { userId_tagId: { userId, tagId } },
      create: { userId, tagId },
      update: {},
    });
  },

  /** Idempotent: removing a tag the customer doesn't have is a no-op. */
  async unassignTag(tenantId: string, userId: string, tagId: string): Promise<void> {
    await prisma.userTag.deleteMany({ where: { userId, tagId, tag: { tenantId } } });
  },

  // --- Notes (Hito 20, parte B) --------------------------------------------

  async findNotes(tenantId: string, userId: string): Promise<CrmNoteRecord[]> {
    const rows = await prisma.userNote.findMany({
      where: { tenantId, userId },
      select: noteSelect,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toNoteRecord);
  },

  async findNoteById(tenantId: string, id: string): Promise<CrmNoteRecord | null> {
    const row = await prisma.userNote.findFirst({ where: { id, tenantId }, select: noteSelect });
    return row ? toNoteRecord(row) : null;
  },

  async createNote(tenantId: string, userId: string, operatorId: string, body: string): Promise<CrmNoteRecord> {
    const row = await prisma.userNote.create({ data: { tenantId, userId, operatorId, body }, select: noteSelect });
    return toNoteRecord(row);
  },

  async deleteNote(tenantId: string, id: string): Promise<void> {
    await prisma.userNote.delete({ where: { id, tenantId } });
  },

  // --- Communications (Hito 20f, A2) ----------------------------------------

  async findCommunications(tenantId: string, userId: string): Promise<CrmCommunicationRecord[]> {
    return prisma.userCommunication.findMany({
      where: { tenantId, userId },
      select: { id: true, bookingId: true, kind: true, status: true, channel: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: PROFILE_COMMUNICATIONS_LIMIT,
    });
  },

  // --- Consent and erasure (Hito 20f, A3-A4) --------------------------------

  async revokeMarketingConsent(tenantId: string, userId: string, now: Date): Promise<void> {
    await prisma.user.update({
      where: { id: userId, tenantId },
      data: { marketingConsent: false, marketingConsentAt: now, marketingConsentSource: "DASHBOARD" },
    });
  },

  /** WhatsApp fase 1, PR 3: records the customer's WhatsApp opt-out (asked from the dashboard or the booking link). */
  async revokeWhatsAppConsent(tenantId: string, userId: string, now: Date): Promise<void> {
    await prisma.user.update({ where: { id: userId, tenantId }, data: { whatsappOptOutAt: now } });
  },

  /**
   * Erases a customer's personal data in one transaction: anonymous name and
   * phone, no email, no consent, `Booking.contactName` cleared, notes and tag
   * links deleted. Bookings and communication rows stay (they hold no PII),
   * so metrics do not change. Irreversible.
   */
  async anonymizeCustomer(tenantId: string, userId: string, now: Date): Promise<void> {
    await prisma.$transaction([
      prisma.userNote.deleteMany({ where: { tenantId, userId } }),
      prisma.userTag.deleteMany({ where: { userId, tag: { tenantId } } }),
      prisma.booking.updateMany({ where: { tenantId, userId }, data: { contactName: null } }),
      prisma.user.update({
        where: { id: userId, tenantId },
        data: {
          name: ANONYMIZED_USER_NAME,
          phoneNumber: `${ANONYMIZED_PHONE_PREFIX}${randomUUID()}`,
          email: null,
          marketingConsent: false,
          marketingConsentAt: null,
          marketingConsentSource: null,
          whatsappOptInAt: null,
          whatsappOptInSource: null,
          whatsappOptOutAt: null,
          anonymizedAt: now,
        },
      }),
    ]);
  },
};
