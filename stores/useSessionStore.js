import { create } from "zustand";

const SESSION_STATUS = {
  INITIALIZING: "initializing",
  READY: "ready",
};

export const useSessionStore = create((set) => ({
  status: SESSION_STATUS.INITIALIZING,
  user: null,

  setSessionInitializing: () => {
    set((state) =>
      state.status === SESSION_STATUS.INITIALIZING
        ? state
        : { ...state, status: SESSION_STATUS.INITIALIZING }
    );
  },

  setSessionUser: (user) => {
    set({
      status: SESSION_STATUS.READY,
      user: user || null,
    });
  },

  clearSession: () => {
    set({
      status: SESSION_STATUS.READY,
      user: null,
    });
  },
}));

export function useSessionStatus() {
  return useSessionStore((state) => state.status);
}

export function useSessionUser() {
  return useSessionStore((state) => state.user);
}

export function useSessionUserId() {
  return useSessionStore((state) => state.user?.id ?? null);
}

export function useSessionRole() {
  return useSessionStore((state) => state.user?.role ?? null);
}

export function useSetSessionInitializing() {
  return useSessionStore((state) => state.setSessionInitializing);
}

export function useSetSessionUser() {
  return useSessionStore((state) => state.setSessionUser);
}

export function useClearSession() {
  return useSessionStore((state) => state.clearSession);
}

export { SESSION_STATUS };
