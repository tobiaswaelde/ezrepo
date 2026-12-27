import { QueryDTO } from '@querry-kit/nest';

import type { UpdateRequestTypeMap } from '../update-requests-query.service.js';

/** Paginated update-request query. */
export class UpdateRequestQueryDto extends QueryDTO<UpdateRequestTypeMap> {}
