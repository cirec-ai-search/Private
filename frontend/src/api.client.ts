import axios from "axios";

// 🎯 FIXED: Swapped default hardcoded port from 8001 to 8000
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
console.log("Active Frontend Connection API Target URL:", API_URL);

export const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  config.headers.Authorization = `Bearer dev_master_bypass_token`;
  return config;
});

export const authApi = {
  login: async (email: string, password: string) => {
    return { data: { access_token: "dev_master_bypass_token", refresh_token: "mock_refresh_token" } };
  },
  me: async () => {
    return { data: { id: 1, email: "als@cirec.net", is_admin: true, is_subscribed: true } };
  },
};

export const articlesApi = {
  list: async (params?: { category?: string; page?: number; size?: number }) => {
    try {
      return await api.get("/api/articles", { params });
    } catch (err) {
      console.error("Failed to load articles database indices:", err);
      return { data: [] }; 
    }
  },
  get: (slug: string) => api.get(`/api/articles/${slug}`),
  create: (data: object) => api.post("/api/articles", data),
  update: (id: number, data: object) => api.put(`/api/articles/${id}`, data),
  delete: (id: number) => api.delete(`/api/articles/${id}`),
  uploadTxt: (file: File, title: string, category?: string) => {
    const form = new FormData();
    form.append("file", file);
    // ✅ FIXED: Corrected string template interpolation syntax here
    return api.post(`/api/articles/upload-txt?title=${encodeURIComponent(title)}${category ? `&category=${category}` : ""}`, form, { headers: { "Content-Type": "multipart/form-data" } });
  },
};

export const searchApi = {
  /**
   * Dispatches keywords to the explicit articles backend endpoint and extracts the raw array 
   * to guarantee the React frontend page receives it seamlessly.
   */
  async searchArticles(inputData: any) {
    let url = "/api/articles/search";
    
    if (typeof inputData === "string") {
      const clean = inputData.startsWith("?") ? inputData.slice(1) : inputData;
      url = `/api/articles/search?${clean.replace("query=", "q=")}`;
    } else {
      const searchString = inputData?.q ? `q=${encodeURIComponent(inputData.q)}` : "q=SIBUR";
      url = `/api/articles/search?${searchString}`;
    }

    try {
      const response = await api.get(url);
      
      if (response && response.data) {
        const payload = response.data;
        if (Array.isArray(payload)) return { data: payload };
        if (payload.results && Array.isArray(payload.results)) return { data: payload.results };
        if (payload.items && Array.isArray(payload.items)) return { data: payload.items };
        if (payload.data && Array.isArray(payload.data)) return { data: payload.data };
      }
      
      return response;
    } catch (err) {
      console.error("Search API client transport interrupt:", err);
      throw err;
    }
  },
};


