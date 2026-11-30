function localTodayYyyyMmDd() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

window.taskApp = function taskApp() {
  return {
    user: null,
    authMode: 'login',
    authForm: { name: '', email: '', password: '' },
    authLoading: false,
    authError: '',

    tasks: [],
    total: 0,
    filters: { status: '', search: '', sort: 'created_at_desc' },
    isLoading: false,
    errorBanner: '',
    searchTimer: null,

    isModalOpen: false,
    editingTaskId: null,
    savingTask: false,
    modalError: '',
    taskForm: { title: '', description: '', status: 'todo', due_date: '' },
    fieldErrors: {},
    confirmDeleteId: null,

    resetSessionState() {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
      this.user = null;
      this.tasks = [];
      this.total = 0;
      this.filters = { status: '', search: '', sort: 'created_at_desc' };
      this.errorBanner = '';
      this.confirmDeleteId = null;
      this.closeModal();
    },

    async init() {
      window.taskApi.setOnUnauthorized(() => {
        this.resetSessionState();
        this.authError = 'Your session expired. Please sign in again.';
      });

      if (window.taskApi.getToken()) {
        try {
          const { user } = await window.taskApi.me();
          this.user = user;
          await this.loadTasks();
        } catch {
          window.taskApi.setToken(null);
        }
      }
    },

    switchAuthMode(mode) {
      this.authMode = mode;
      this.authError = '';
    },

    async demoLogin(email) {
      this.authMode = 'login';
      this.authForm.email = email;
      this.authForm.password = 'password123';
      await this.submitAuth();
    },

    async submitAuth() {
      this.authError = '';
      this.authLoading = true;
      try {
        const res =
          this.authMode === 'register'
            ? await window.taskApi.register({
                name: this.authForm.name,
                email: this.authForm.email,
                password: this.authForm.password,
              })
            : await window.taskApi.login({
                email: this.authForm.email,
                password: this.authForm.password,
              });

        window.taskApi.setToken(res.token);
        this.user = res.user;
        this.authForm = { name: '', email: '', password: '' };
        await this.loadTasks();
      } catch (err) {
        const firstDetail = err.details?.[0]?.message;
        this.authError = firstDetail || err.message;
      } finally {
        this.authLoading = false;
      }
    },

    signOut() {
      window.taskApi.setToken(null);
      this.resetSessionState();
    },

    async loadTasks() {
      if (!this.user) return;
      this.isLoading = true;
      this.errorBanner = '';
      try {
        const res = await window.taskApi.listTasks(this.filters);
        this.tasks = res.data;
        this.total = res.meta.total;
      } catch (err) {
        this.errorBanner = err.message;
      } finally {
        this.isLoading = false;
      }
    },

    setStatusFilter(status) {
      this.filters.status = status;
      this.loadTasks();
    },

    onSearchInput() {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => this.loadTasks(), 250);
    },

    openCreateModal() {
      this.editingTaskId = null;
      this.taskForm = { title: '', description: '', status: 'todo', due_date: '' };
      this.fieldErrors = {};
      this.modalError = '';
      this.isModalOpen = true;
    },

    openEditModal(task) {
      this.editingTaskId = task.id;
      this.taskForm = {
        title: task.title,
        description: task.description || '',
        status: task.status,
        due_date: task.due_date || '',
      };
      this.fieldErrors = {};
      this.modalError = '';
      this.isModalOpen = true;
    },

    closeModal() {
      this.isModalOpen = false;
      this.editingTaskId = null;
      this.fieldErrors = {};
      this.modalError = '';
    },

    async saveTask() {
      this.savingTask = true;
      this.fieldErrors = {};
      this.modalError = '';
      this.errorBanner = '';
      try {
        const payload = {
          title: this.taskForm.title,
          description: this.taskForm.description,
          status: this.taskForm.status,
          due_date: this.taskForm.due_date ? this.taskForm.due_date : null,
        };

        if (this.editingTaskId) {
          await window.taskApi.updateTask(this.editingTaskId, payload);
        } else {
          await window.taskApi.createTask(payload);
        }

        this.closeModal();
        await this.loadTasks();
      } catch (err) {
        if (err.details?.length) {
          const knownFields = new Set(['title', 'description', 'status', 'due_date']);
          let hasKnownField = false;
          for (const d of err.details) {
            this.fieldErrors[d.field] = d.message;
            if (knownFields.has(d.field)) {
              hasKnownField = true;
            }
          }
          if (!hasKnownField) {
            this.modalError = err.details[0].message;
          }
        } else {
          this.modalError = err.message;
        }
      } finally {
        this.savingTask = false;
      }
    },

    async quickStatusChange(task, selectEl) {
      this.errorBanner = '';
      const newStatus = selectEl.value;
      try {
        await window.taskApi.updateTask(task.id, { status: newStatus });
        await this.loadTasks();
      } catch (err) {
        selectEl.value = task.status;
        this.errorBanner = err.message;
      }
    },

    async confirmDelete(taskId) {
      this.errorBanner = '';
      try {
        await window.taskApi.deleteTask(taskId);
        this.confirmDeleteId = null;
        await this.loadTasks();
      } catch (err) {
        this.errorBanner = err.message;
      }
    },

    isOverdue(task) {
      return Boolean(task.due_date && task.status !== 'done' && task.due_date < localTodayYyyyMmDd());
    },

    statusLabel(status) {
      if (status === 'in_progress') return 'In Progress';
      if (status === 'done') return 'Done';
      return 'To Do';
    },
  };
};
