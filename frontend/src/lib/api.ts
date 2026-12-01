import axios from "axios";

const BASE_URL = "http://localhost:8001/api";

export const adminApi = {
  async stats() {
    return axios.get(`${BASE_URL}/admin/stats`);
  },
  async users() {
    return axios.get(`${BASE_URL}/admin/users`);
  },
};

export const articlesApi = {
  async list() {
    return axios.get(`${BASE_URL}/articles`);
  },
  async uploadTxt(formData: FormData) {
    return axios.post(`${BASE_URL}/articles/upload-txt`, formData);
  },
};


