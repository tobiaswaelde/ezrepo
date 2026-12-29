import { randomUUID } from 'node:crypto';

import { ConflictException } from '@nestjs/common';

import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';

const leaseDurationMs = 10 * 60_000;

/** Temporary reservation of a job or task for one runner. */
export interface RunnerLease {
  /** Time at which the reservation ends without a heartbeat. */
  expiresAt: Date;
  /** Secret that the runner must repeat. */
  id: string;
}

/**
 * Calculate the end of a lease that starts or is extended now.
 *
 * @param now - Current time.
 * @returns The new expiry.
 */
export function leaseExpiry(now: Date): Date {
  return new Date(now.getTime() + leaseDurationMs);
}

/**
 * Lease one job or task. Parallel callers never receive the same row, if the candidate skips locked rows.
 *
 * @param prisma - Database client used for persisted application state.
 * @param table - Table that contains the jobs or tasks.
 * @param now - Current time.
 * @param candidate - Query that selects and locks the identifier of at most one row.
 * @returns The identifier with its lease, or null when no row is available.
 */
export async function leaseNext(
  prisma: PrismaService,
  table: 'update_jobs' | 'work_item_tasks',
  now: Date,
  candidate: Prisma.Sql,
): Promise<{ id: string; lease: RunnerLease } | null> {
  const lease = { expiresAt: leaseExpiry(now), id: randomUUID() };
  const [claimed] = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    UPDATE ${Prisma.raw(`"${table}"`)}
    SET
      "status" = 'LEASED', "leaseId" = ${lease.id}::uuid, "leaseExpiresAt" = ${lease.expiresAt},
      "attempt" = "attempt" + 1, "startedAt" = ${now}, "updatedAt" = ${now}
    WHERE "id" = (${candidate})
    RETURNING "id"
  `);
  return claimed ? { id: claimed.id, lease } : null;
}

/**
 * Check whether a runner may still report a result.
 *
 * @param entry - Locked job or task.
 * @param entry.leaseExpiresAt - Expiry of the current lease.
 * @param entry.leaseId - Identifier of the last lease.
 * @param entry.status - Current status.
 * @param leaseId - Lease that the runner received.
 * @param now - Current time.
 * @returns True for a running lease, or false when the result was already stored.
 * @throws ConflictException - The lease is wrong or expired, or the work was cancelled.
 */
export function assertLease(
  entry: { leaseExpiresAt: Date | null; leaseId: string | null; status: string },
  leaseId: string,
  now: Date,
): boolean {
  if (entry.leaseId !== leaseId || entry.status === 'CANCELLED') throw new ConflictException('The lease is not valid.');
  if (entry.status !== 'LEASED') return false;
  if (!entry.leaseExpiresAt || entry.leaseExpiresAt <= now) throw new ConflictException('The lease is not valid.');
  return true;
}
