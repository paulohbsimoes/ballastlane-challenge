(function () {
  const TOKEN_KEY = 'task_manager_token';
  let onUnauthorized = null;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  }

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (options.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(path, {
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (response.status === 204) {
      return null;
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 401 && !options.skipAuthReset) {
        setToken(null);
        if (typeof onUnauthorized === 'function') {
          onUnauthorized();
        }
      }
      const err = payload?.error || {};
      const error = new Error(err.message || `Request failed (${response.status})`);
      error.status = response.status;
      error.code = err.code || 'REQUEST_ERROR';
      error.details = Array.isArray(err.details) ? err.details : [];
      throw error;
    }

    return payload;
  }

  window.taskApi = {
    getToken,
    setToken,
    setOnUnauthorized(cb) {
      onUnauthorized = cb;
    },
    register(data) {
      return request('/api/auth/register', { method: 'POST', body: data, skipAuthReset: true });
    },
    login(data) {
      return request('/api/auth/login', { method: 'POST', body: data, skipAuthReset: true });
    },
    me() {
      return request('/api/auth/me', { method: 'GET' });
    },
    listTasks(filters) {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.search && filters.search.trim()) params.set('search', filters.search.trim());
      if (filters.sort) params.set('sort', filters.sort);
      const qs = params.toString();
      return request(`/api/tasks${qs ? `?${qs}` : ''}`, { method: 'GET' });
    },
    createTask(data) {
      return request('/api/tasks', { method: 'POST', body: data });
    },
    updateTask(id, data) {
      return request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: data });
    },
    deleteTask(id) {
      return request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
  };
})();
