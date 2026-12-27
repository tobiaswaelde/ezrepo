import { QueryDTO } from '@querry-kit/nest';

import type { PackageUpdateTypeMap } from '../package-updates-query.service.js';

/** Paginated package-update query. */
export class PackageUpdateQueryDto extends QueryDTO<PackageUpdateTypeMap> {}
