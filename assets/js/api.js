const API_URL = "http://localhost:3000";
async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  if (!response.ok) throw new Error(`API error ${response.status}`);
  if (response.status === 204) return null;
  return response.json();
}
const API = {
  get: endpoint => apiRequest(endpoint),
  post: (endpoint, data) => apiRequest(endpoint, { method: "POST", body: JSON.stringify(data) }),
  patch: (endpoint, data) => apiRequest(endpoint, { method: "PATCH", body: JSON.stringify(data) }),
  put: (endpoint, data) => apiRequest(endpoint, { method: "PUT", body: JSON.stringify(data) }),
  delete: endpoint => apiRequest(endpoint, { method: "DELETE" })
};
