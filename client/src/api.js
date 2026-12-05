import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

export const customersAPI = {
  getAll: (search = '') => api.get(`/customers?search=${search}`),
  getOne: (id) => api.get(`/customers/${id}`),
  create: (data) => api.post('/customers', data),
  update: (id, data) => api.put(`/customers/${id}`, data),
  delete: (id) => api.delete(`/customers/${id}`),
};

export const measurementsAPI = {
  getByCustomer: (customerId) => api.get(`/measurements/customer/${customerId}`),
  getOne: (id) => api.get(`/measurements/${id}`),
  create: (data) => api.post('/measurements', data),
  update: (id, data) => api.put(`/measurements/${id}`, data),
  delete: (id) => api.delete(`/measurements/${id}`),
};

export const ordersAPI = {
  getAll: (params = {}) => api.get('/orders', { params }),
  getOne: (id) => api.get(`/orders/${id}`),
  getStats: () => api.get('/orders/stats/summary'),
  create: (data) => api.post('/orders', data),
  update: (id, data) => api.put(`/orders/${id}`, data),
  delete: (id) => api.delete(`/orders/${id}`),
};

export const tailorsAPI = {
  getAll: () => api.get('/tailors'),
  getOne: (id) => api.get(`/tailors/${id}`),
  getOrders: (id) => api.get(`/tailors/${id}/orders`),
  create: (data) => api.post('/tailors', data),
  update: (id, data) => api.put(`/tailors/${id}`, data),
  delete: (id) => api.delete(`/tailors/${id}`),
};
