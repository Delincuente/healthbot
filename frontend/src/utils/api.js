const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Network error' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  startSession: (patientId) =>
    request('/chat/session', { method: 'POST', body: JSON.stringify({ patientId }) }),

  sendMessage: (sessionId, message) =>
    request('/chat/message', { method: 'POST', body: JSON.stringify({ sessionId, message }) }),

  submitFeedback: (sessionId, messageId, rating) =>
    request('/chat/feedback', { method: 'POST', body: JSON.stringify({ sessionId, messageId, rating }) }),

  escalate: (sessionId) =>
    request('/chat/escalate', { method: 'POST', body: JSON.stringify({ sessionId }) }),

  getFaqs: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/faqs?${qs}`);
  },

  createFaq: (data) =>
    request('/faqs', { method: 'POST', body: JSON.stringify(data) }),

  updateFaq: (id, data) =>
    request(`/faqs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  deleteFaq: (id) =>
    request(`/faqs/${id}`, { method: 'DELETE' }),

  getUnanswered: () => request('/faqs/unanswered'),

  getFaqStats: () => request('/faqs/stats'),
};
