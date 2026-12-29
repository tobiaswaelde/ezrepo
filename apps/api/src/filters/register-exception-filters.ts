import type { INestApplication } from '@nestjs/common';

import { PrismaExceptionFilter } from '../prisma/prisma-exception.filter.js';
import { HttpExceptionFilter } from './http-exception.filter.js';

/**
 * Register the exception filters of the API. The server and the tests share this function to use the same order.
 *
 * @param app - Application that receives the filters.
 * @returns No return value.
 */
export function registerExceptionFilters(app: INestApplication): void {
  // Nest checks global filters from last to first. The catch-all filter must be first, or no other filter runs.
  app.useGlobalFilters(new HttpExceptionFilter(), new PrismaExceptionFilter());
}
