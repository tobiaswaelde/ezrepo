import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { GuidesController } from './guides.controller.js';
import { GuidesService } from './guides.service.js';

@Module({
  controllers: [GuidesController],
  imports: [CaslModule],
  providers: [GuidesService],
})
export class GuidesModule {}
