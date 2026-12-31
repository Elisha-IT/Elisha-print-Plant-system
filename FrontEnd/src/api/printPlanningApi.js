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
  getPendingCarryover: (beforeDate) =>
    API.get('/print-planning/pending-carryover', { params: { beforeDate } }),
  carryForwardPlan: (planId, data) =>
    API.post(`/print-planning/plans/${planId}/carry-forward`, data),

  // Daily Outputs & QC
  getOutputs: (params = {}) => API.get('/print-planning/outputs', { params }),
  createOutput: (data) => API.post('/print-planning/outputs', data),
  recordOutputQc: (outputId, data) =>
    API.post(`/print-planning/outputs/${outputId}/qc`, data),

  // Reconciliation, Calendar & Summary
  getReconciliation: (date) =>
    API.get('/print-planning/reconciliation', { params: { date } }),
  getCalendarSummary: (month) =>
    API.get('/print-planning/calendar-summary', { params: { month } }),
  getSummary: (date) => API.get('/print-planning/summary', { params: { date } }),
  getActiveOpen: () => API.get('/print-planning/active-open'),
};