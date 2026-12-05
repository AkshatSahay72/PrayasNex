import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient } from '../api/client';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  xp?: number;
  level?: number;
  assigned_teacher_id?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, role?: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  loginDemoTeacher: () => Promise<void>;
  logout: () => void;
}

const STORAGE_KEY = 'prayasnex_auth';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restore = async () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.token) {
            const me = await apiClient.getMe(parsed.token);
            setUser(me);
            setToken(parsed.token);
          }
        }
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      } finally {
        setLoading(false);
      }
    };
    restore();
  }, []);

  const persistSession = (data: { access_token: string; student: AuthUser }) => {
    setToken(data.access_token);
    setUser(data.student);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: data.access_token, student: data.student }));
  };

  const login = async (email: string, password: string) => {
    const data = await apiClient.loginUser({ email, password });
    persistSession(data);
  };

  const register = async (name: string, email: string, password: string, role: string = 'student') => {
    const data = await apiClient.registerUser({ name, email, password, role });
    persistSession(data);
  };

  const loginDemo = async () => {
    const data = await apiClient.loginDemo();
    persistSession(data);
  };

  const loginDemoTeacher = async () => {
    const data = await apiClient.loginDemoTeacher();
    persistSession(data);
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, loginDemo, loginDemoTeacher, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
