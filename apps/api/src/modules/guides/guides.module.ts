import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { GuidesController } from './guides.controller.js';
import { GuidesService } from './guides.service.js';
import { SetupProgressController } from './setup-progress.controller.js';
import { SetupProgressService } from './setup-progress.service.js';

@Module({
  controllers: [GuidesController, SetupProgressController],
  imports: [CaslModule],
  providers: [GuidesService, SetupProgressService],
})
export class GuidesModule {}
