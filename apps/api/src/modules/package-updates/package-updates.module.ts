import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { RunnersModule } from '../runners/runners.module.js';
import { PackageInventoryController } from './package-inventory.controller.js';
import { PackageInventoryService } from './package-inventory.service.js';
import { PackageUpdatesQueryService } from './package-updates-query.service.js';
import { PackageUpdatesController } from './package-updates.controller.js';
import { SecurityUpdateService } from './security-update.service.js';

/** Registers package inventories and the overview of available updates. */
@Module({
  imports: [CaslModule, RunnersModule],
  controllers: [PackageInventoryController, PackageUpdatesController],
  providers: [PackageInventoryService, PackageUpdatesQueryService, SecurityUpdateService],
  exports: [SecurityUpdateService],
})
export class PackageUpdatesModule {}
