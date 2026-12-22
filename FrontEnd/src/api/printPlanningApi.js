import API from './axiosInstance';

export const printPlanningApi = {
  // Groups
  getGroups: () => API.get('/print-planning/groups'),
  createGroup: (data) => API.post('/print-planning/groups', data),
  updateGroup: (id, data) => API.put(`/print-planning/groups/${id}`, data),
  deleteGroup: (id) => API.delete(`/print-planning/groups/${id}`),

  // Daily Plans
  getPlans: (params = {}) => API.get('/print-planning/plans', { params }),
  createPlan: (data) => API.post('/print-planning/plans', data),
  updatePlan: (id, data) => API.put(`/print-planning/plans/${id}`, data),
  deletePlan: (id) => API.delete(`/print-planning/plans/${id}`),

  // Daily Outputs
  getOutputs: (params = {}) => API.get('/print-planning/outputs', { params }),
  createOutput: (data) => API.post('/print-planning/outputs', data),

  // Group-wise Summary
  getSummary: (date) => API.get('/print-planning/summary', { params: { date } }),
};