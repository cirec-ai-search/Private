import { create } from "zustand";
import axios from "axios";

// 🎯 LOCK API TO BASE ENVIRONMENT PORT WITH AUTOMATIC FALLBACK TO 8000
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface User {
  id: number;
  email: string;
  full_name?: string;
  is_active: boolean;
  is_subscribed?: boolean; 
  is_admin?: boolean;       
}

interface AuthState {
  user: User | null;
  loading: boolean;
  register: (email: string, password: string, full_name: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  fetchMe: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: false,

  register: async (email, password, full_name) => {
    await axios.post(`${API_BASE_URL}/api/auth/register`, {
      email,
      password,
      full_name,
    });

    // 🎯 FIX: Changed from URLSearchParams to raw JSON matching LoginRequest schema
    const loginRes = await axios.post(`${API_BASE_URL}/api/auth/login`, {
      email,
      password,
    });

    localStorage.setItem("access_token", loginRes.data.access_token);
    localStorage.setItem("refresh_token", loginRes.data.refresh_token);

    const me = await axios.get(`${API_BASE_URL}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${loginRes.data.access_token}`,
      },
    });

    // 🎯 BLOCK VALIDATION CORRUPTION: If the response is a Pydantic structure array, catch and stop it
    if (Array.isArray(me.data) || (me.data && ('detail' in me.data || 'msg' in me.data || 'type' in me.data))) {
      throw new Error("Backend authentication yielded an invalid validation state structure.");
    }

    set({ user: me.data });
  },

  login: async (email, password) => {
    // 🎯 FIX: Send a standard JSON object containing email and password
    const loginPayload = { email, password };

    const res = await axios.post(`${API_BASE_URL}/api/auth/login`, loginPayload);

    localStorage.setItem("access_token", res.data.access_token);
    localStorage.setItem("refresh_token", res.data.refresh_token);

    const me = await axios.get(`${API_BASE_URL}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${res.data.access_token}`,
      },
    });

    // 🎯 BLOCK VALIDATION CORRUPTION: Ensure it is a clean User layout profile before saving
    if (Array.isArray(me.data) || (me.data && ('detail' in me.data || 'msg' in me.data || 'type' in me.data))) {
      throw new Error("Backend user profile fetch returned a validation runtime object.");
    }

    set({ user: me.data });
  },

  logout: () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    set({ user: null });
  },

  fetchMe: async () => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    try {
      const res = await axios.get(`${API_BASE_URL}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      
      // 🎯 BLOCK VALIDATION CORRUPTION: Silently return if token exchange returns error details
      if (Array.isArray(res.data) || (res.data && ('detail' in res.data || 'msg' in res.data || 'type' in res.data))) {
        localStorage.removeItem("access_token");
        set({ user: null });
        return;
      }
      
      set({ user: res.data });
    } catch {
      localStorage.removeItem("access_token");
      set({ user: null });
    }
  },
}));



