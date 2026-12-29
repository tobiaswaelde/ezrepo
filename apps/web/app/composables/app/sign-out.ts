import { useAuthStore } from '~/store/auth';

/** End the session from any control and share the pending state between them. */
export function useSignOut() {
  const auth = useAuthStore();
  const signingOut = useState<boolean>('ezrepo.signing-out', () => false);

  /** End the browser session before returning to the public sign-in route. */
  async function signOut(): Promise<void> {
    if (signingOut.value) return;

    signingOut.value = true;
    try {
      await auth.signOut();
      await navigateTo('/auth/signin');
    } finally {
      signingOut.value = false;
    }
  }

  return { signingOut, signOut };
}
