import { Module } from '@nestjs/common';

import { RunnersModule } from '../runners/runners.module.js';
import { PackageInventoryController } from './package-inventory.controller.js';
import { PackageInventoryService } from './package-inventory.service.js';

/** Registers package inventories and the overview of available updates. */
@Module({
  imports: [RunnersModule],
  controllers: [PackageInventoryController],
  providers: [PackageInventoryService],
})
export class PackageUpdatesModule {}
