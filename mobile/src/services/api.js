import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY_API_URL = 'smart_attendance_api_url';
const STORAGE_KEY_N8N_SETTINGS = 'smart_attendance_n8n_settings';
export const DEFAULT_API_BASE_URL = 'http://10.173.51.77:5000/api';

let currentBaseUrl = DEFAULT_API_BASE_URL;

export async function loadSavedApiUrl() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY_API_URL);
    if (saved && saved.trim()) {
      currentBaseUrl = saved.trim().replace(/\/$/, '');
    }
  } catch {
    // keep default
  }
  return currentBaseUrl;
}

export async function saveApiUrl(url) {
  const cleaned = url.trim().replace(/\/$/, '');
  currentBaseUrl = cleaned || DEFAULT_API_BASE_URL;
  await AsyncStorage.setItem(STORAGE_KEY_API_URL, currentBaseUrl);
  return currentBaseUrl;
}

export function getCurrentApiUrl() {
  return currentBaseUrl;
}

export async function loadN8nSettings() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_N8N_SETTINGS);
    if (!raw) return { webhookUrl: '', hodEmail: '', teacherName: '' };
    const parsed = JSON.parse(raw);
    return {
      webhookUrl: String(parsed?.webhookUrl || ''),
      hodEmail: String(parsed?.hodEmail || ''),
      teacherName: String(parsed?.teacherName || '')
    };
  } catch {
    return { webhookUrl: '', hodEmail: '', teacherName: '' };
  }
}

export async function saveN8nSettings(settings) {
  const payload = {
    webhookUrl: String(settings?.webhookUrl || '').trim(),
    hodEmail: String(settings?.hodEmail || '').trim(),
    teacherName: String(settings?.teacherName || '').trim()
  };
  await AsyncStorage.setItem(STORAGE_KEY_N8N_SETTINGS, JSON.stringify(payload));
  return payload;
}

async function request(path, options = {}) {
  const { timeoutMs = 8000, headers, ...fetchOptions } = options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${currentBaseUrl}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(headers || {})
      },
      signal: controller.signal,
      ...fetchOptions
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.error || `HTTP ${response.status}`);
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export const mobileApi = {
  async checkHealth() {
    try {
      const data = await request('/health');
      return data;
    } catch (err) {
      return { ok: false, error: err?.message || 'Cannot reach backend server' };
    }
  },

  fetchStudents(department = '') {
    const q = department ? `?department=${encodeURIComponent(department)}` : '';
    return request(`/students${q}`);
  },

  createOrUpdateStudent(student) {
    return request('/students', {
      method: 'POST',
      body: JSON.stringify(student)
    });
  },

  bulkImportStudents(students) {
    return request('/students/bulk', {
      method: 'POST',
      body: JSON.stringify({ students })
    });
  },

  deleteStudent(rollNumber) {
    return request(`/students/${encodeURIComponent(rollNumber)}`, {
      method: 'DELETE'
    });
  },

  clearStudents() {
    return request('/students', {
      method: 'DELETE'
    });
  },

  fetchAttendanceByDate(date) {
    return request(`/attendance?date=${encodeURIComponent(date)}`);
  },

  async scanAttendance({ rollNumber, date, timestamp, method }) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${currentBaseUrl}/attendance/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ rollNumber, date, timestamp, method })
      });
      const data = await response.json().catch(() => null);
      if (response.status === 404 && data?.status === 'unknown') {
        return data;
      }
      if (!response.ok) {
        throw new Error(data?.error || `HTTP ${response.status}`);
      }
      return data;
    } finally {
      clearTimeout(timeout);
    }
  },

  updateAttendanceStatus({ rollNumber, date, status }) {
    return request('/attendance', {
      method: 'PATCH',
      body: JSON.stringify({ rollNumber, date, status })
    });
  },

  sendHodReport({ date, hodEmail, webhookUrl, teacherName, department = 'CSBS' }) {
    return request('/attendance/send-hod', {
      method: 'POST',
      timeoutMs: 35000,
      body: JSON.stringify({ date, hodEmail, webhookUrl, teacherName, department })
    });
  }
};
