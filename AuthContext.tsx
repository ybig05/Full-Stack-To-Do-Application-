import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { User, AuthResponse, RegisterPayload, LoginPayload } from "../types";

const API_BASE = "http://localhost:5000";

// ─── API helper ─────────────────────────────────────────────────────────────

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Request failed");
  return data as T;
}

// ─── Context types ──────────────────────────────────────────────────────────

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
  verifyToken: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── Provider ───────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("token"));
  const [loading, setLoading] = useState<boolean>(true);

  const saveAuth = (newToken: string, newUser: User) => {
    localStorage.setItem("token", newToken);
    localStorage.setItem("user", JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  };

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken(null);
    setUser(null);
  }, []);

  const verifyToken = useCallback(async (): Promise<boolean> => {
    const stored = localStorage.getItem("token");
    if (!stored) return false;
    try {
      await apiFetch("/protected", {}, stored);
      return true;
    } catch {
      logout();
      return false;
    }
  }, [logout]);

  // Restore session on mount
  useEffect(() => {
    const storedToken = localStorage.getItem("token");
    const storedUser = localStorage.getItem("user");
    if (storedToken && storedUser) {
      setToken(storedToken);
      setUser(JSON.parse(storedUser) as User);
      verifyToken().finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [verifyToken]);

  const login = async (payload: LoginPayload) => {
    const res = await apiFetch<AuthResponse>("/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    saveAuth(res.token, res.user);
  };

  const register = async (payload: RegisterPayload) => {
    const res = await apiFetch<AuthResponse>("/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    saveAuth(res.token, res.user);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, verifyToken }}>
      {children}
    </AuthContext.Provider>
  );
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

// ─── Utility ─────────────────────────────────────────────────────────────────

export { apiFetch };
