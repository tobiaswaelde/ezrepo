import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';

/**
 * Result of comparing the migrations in this release with the database.
 *
 * `unknown` means that the database does not track migrations or that they could not be read. It never blocks anything.
 */
export type SchemaState = 'ok' | 'outdated' | 'unknown';

/** Seconds after which a state other than `ok` is checked again. */
export const schemaRecheckSeconds = 15;

/** Detects database migrations that this release needs but that were not applied. */
@Injectable()
export class SchemaStateService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SchemaStateService.name);
  private checkedAt = 0;
  private pendingCheck?: Promise<SchemaState>;
  private state: SchemaState = 'unknown';

  /**
   * Initialize SchemaStateService with its required dependencies.
   *
   * @param prisma - Database client used to read the applied migrations.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Check the database before the application accepts requests.
   *
   * @returns A promise that resolves when the operation completes.
   */
  async onApplicationBootstrap(): Promise<void> {
    await this.getState();
  }

  /**
   * Return the current state. It is read again at most every 15 seconds until it is `ok`, so no restart is needed.
   *
   * @returns Whether the database has every migration of this release.
   */
  async getState(): Promise<SchemaState> {
    const isCurrent = this.checkedAt > 0 && Date.now() - this.checkedAt < schemaRecheckSeconds * 1000;
    if (this.state === 'ok' || isCurrent) return this.state;

    this.pendingCheck ??= this.check().finally(() => {
      this.pendingCheck = undefined;
    });
    return this.pendingCheck;
  }

  /**
   * Compare the bundled migrations with the database and log a change of the state.
   *
   * @returns The new state.
   */
  private async check(): Promise<SchemaState> {
    const previousState = this.state;
    let missing: string[] = [];
    try {
      missing = await this.findMissingMigrations();
      this.state = missing.length > 0 ? 'outdated' : 'ok';
    } catch {
      this.state = 'unknown';
    }
    this.checkedAt = Date.now();

    if (this.state === 'outdated' && previousState !== 'outdated') {
      this.logger.error(
        `The database schema is outdated. Requests and background jobs are paused until these migrations are applied: ${missing.join(', ')}`,
      );
    } else if (this.state === 'ok' && previousState === 'outdated') {
      this.logger.log('The database schema is up to date. Requests and background jobs continue.');
    }
    return this.state;
  }

  /**
   * List bundled migrations without a finished row. Failed and rolled back migrations count as missing.
   *
   * @returns Names of the missing migrations in the order in which they must be applied.
   * @throws Error - When the bundled migrations or the migration table cannot be read.
   */
  private async findMissingMigrations(): Promise<string[]> {
    const entries = await readdir(resolve('prisma/migrations'), { withFileTypes: true });
    const applied = await this.prisma.$queryRaw<{ migration_name: string }[]>`
      SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
    `;
    const appliedNames = new Set(applied.map(({ migration_name: name }) => name));
    return entries
      .filter((entry) => entry.isDirectory() && !appliedNames.has(entry.name))
      .map(({ name }) => name)
      .sort((left, right) => left.localeCompare(right));
  }
}
