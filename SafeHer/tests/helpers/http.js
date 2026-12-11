import axios from 'axios';
import { BASE_URL } from './config.js';

// An axios instance that never throws on non-2xx, so tests can assert on any status.
export const http = axios.create({
  baseURL: BASE_URL,
  validateStatus: () => true,
  timeout: 15000
});

export const api = axios.create({
  baseURL: `${BASE_URL}/api`,
  validateStatus: () => true,
  timeout: 15000
});
