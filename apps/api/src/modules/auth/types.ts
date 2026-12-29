import type { AuthProvider, UserRole } from '../../generated/prisma/client.js';
import type { ApiTokenAccess } from '../api-tokens/api-token.service.js';

export interface AuthenticatedUser {
  /** Reduced access, present only when the request used an API token instead of a session. */
  apiToken?: ApiTokenAccess;
  authProvider: AuthProvider;
  avatarUpdatedAt?: Date | null;
  firstName?: string | null;
  id: string;
  lastName?: string | null;
  role: UserRole;
  username: string;
}

export interface AuthResult {
  accessToken: string;
  user: AuthenticatedUser;
}
