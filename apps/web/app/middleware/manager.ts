import { useAuthStore } from '~/store/auth';
import { hasAccess } from '~/util/access';

/** Keep security-alert data inaccessible to viewers without manager privileges. */
export default defineNuxtRouteMiddleware(() => {
  if (!import.meta.client) return;
  if (!hasAccess(useAuthStore().user?.role, 'MANAGER')) return navigateTo('/');
});
