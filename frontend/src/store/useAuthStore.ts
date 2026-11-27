import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '../types';

interface AuthState {
  token: string | null;
  user: User | null;
  sessionExpiredMsg: string | null;
  setAuth: (token: string, user: User) => void;
  logout: (reason?: string) => void;
  clearExpiredMsg: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      sessionExpiredMsg: null,
      setAuth: (token, user) =>
        set({ token, user, sessionExpiredMsg: null }),
      logout: (reason) =>
        set({
          token: null,
          user: null,
          sessionExpiredMsg: reason ?? null,
        }),
      clearExpiredMsg: () => set({ sessionExpiredMsg: null }),
    }),
    {
      name: 'viajes-lili-auth',
      partialize: (state) => ({ token: state.token, user: state.user }),
    },
  ),
);