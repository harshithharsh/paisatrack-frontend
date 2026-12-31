import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type AuthState } from '@/lib/api';
import { clearSavedChats } from '@/lib/chatStorage';

export const AUTH_KEY = ['auth'];

/** Whether a login exists, whether this browser is signed in, and the name to show. */
export const useAuth = () => useQuery({ queryKey: AUTH_KEY, queryFn: api.auth, staleTime: 5 * 60_000, retry: false });

function useAuthChange<V>(fn: (v: V) => Promise<AuthState>, clear = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (state) => {
      // Signing out drops everything loaded for the previous session; signing in reloads it.
      qc.setQueryData(AUTH_KEY, state);
      const others = { predicate: (q: { queryKey: readonly unknown[] }) => q.queryKey[0] !== 'auth' };
      if (clear) qc.removeQueries(others);
      else qc.invalidateQueries(others);
    },
  });
}
export const useCreateLogin = () => useAuthChange((v: { name: string; email: string; password: string }) => api.createLogin(v.name, v.email, v.password));
export const useLogIn = () => useAuthChange((v: { email: string; password: string }) => api.logIn(v.password, v.email));
export const useSignUp = () => useAuthChange(api.signUp);
export const useGoogleSignIn = () => useAuthChange(api.googleSignIn);
/** Changes your own name; only the signed-in state is updated. */
export const useSetName = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.setName, onSuccess: (state) => qc.setQueryData(AUTH_KEY, state) });
};
// Signing out also forgets the saved Rupa chats in this browser, so the next account starts clean.
export const useLogOut = () => useAuthChange<void>(async () => {
  const state = await api.logOut();
  clearSavedChats();
  return state;
}, true);

// Deleting the account also forgets this browser's saved Rupa chats.
export const useDeleteAccount = () => useAuthChange<void>(async () => {
  const state = await api.deleteAccount();
  clearSavedChats();
  return state;
}, true);
