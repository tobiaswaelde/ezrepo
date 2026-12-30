import { useAuthStore } from '~/store/auth';
import { hasAccess } from '~/util/access';

/** Keep security-alert data inaccessible to viewers without manager privileges. */
export default defineNuxtRouteMiddleware((to) => {
  if (!import.meta.client || to.meta.unavailable) return;
  if (!hasAccess(useAuthStore().user?.role, 'MANAGER')) return navigateTo('/');
});
