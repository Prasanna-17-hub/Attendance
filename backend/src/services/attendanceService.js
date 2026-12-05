import {
  ATTENDANCE_METHOD,
  ATTENDANCE_STATUS,
  FIELD_LIMITS,
  SCAN_RESULT_STATUS
} from '../constants/attendance.js';
import { env } from '../config/env.js';
import { AppError, NotFoundError, ValidationError } from '../errors/AppError.js';
import { attendanceRepository as defaultAttendanceRepository } from '../repositories/attendanceRepository.js';
import { studentRepository as defaultStudentRepository } from '../repositories/studentRepository.js';
import { isValidDateString, requireValidDateString, toIsoTimestamp } from '../utils/dateTime.js';
import { normalizeRollNumber } from '../utils/rollNumber.js';

function normalizeMethod(rawMethod, fallback) {
  const method = typeof rawMethod === 'string' ? rawMethod.trim() : '';
  const resolved = method || fallback;
  if (resolved.length > FIELD_LIMITS.METHOD_MAX) {
    throw new ValidationError(`method must be at most ${FIELD_LIMITS.METHOD_MAX} characters`);
  }
  return resolved;
}

function normalizeStatus(rawStatus) {
  return rawStatus === ATTENDANCE_STATUS.ABSENT
    ? ATTENDANCE_STATUS.ABSENT
    : ATTENDANCE_STATUS.PRESENT;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function validateWebhookUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new ValidationError(
      'n8n webhook URL is not configured. Add it in the app or set N8N_WEBHOOK_URL in backend/.env'
    );
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ValidationError('Invalid n8n webhook URL');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new ValidationError('n8n webhook URL must start with http:// or https://');
  }
  parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  return parsed.toString();
}

function formatTimeDisplay(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function buildHodEmailContent({ date, department, summary, presentStudents, absentStudents, teacherName }) {
  const emailSubject = `[${department} Attendance] ${date} — ${summary.present}/${summary.total} Present (${summary.attendancePercentage}%)`;

  const presentLines =
    presentStudents.length > 0
      ? presentStudents
          .map((s, i) => `${i + 1}. ${s.rollNumber} — ${s.name} (${formatTimeDisplay(s.timestamp)})`)
          .join('\n')
      : 'None';

  const absentLines =
    absentStudents.length > 0
      ? absentStudents.map((s, i) => `${i + 1}. ${s.rollNumber} — ${s.name}`).join('\n')
      : 'None (100% Attendance)';

  const emailText = [
    `Panimalar Engineering College — Department of ${department}`,
    `Attendance Report for ${date}`,
    `Submitted By: ${teacherName}`,
    '',
    `Total Students: ${summary.total}`,
    `Present: ${summary.present}`,
    `Absent: ${summary.absent}`,
    `Attendance %: ${summary.attendancePercentage}%`,
    '',
    `PRESENT STUDENTS (${presentStudents.length}):`,
    presentLines,
    '',
    `ABSENT STUDENTS (${absentStudents.length}):`,
    absentLines
  ].join('\n');

  const presentRowsHtml =
    presentStudents.length > 0
      ? presentStudents
          .map(
            (s, i) =>
              `<tr><td style="padding:6px 10px;border:1px solid #e4e4e7;">${i + 1}</td>` +
              `<td style="padding:6px 10px;border:1px solid #e4e4e7;font-family:monospace;">${escapeHtml(s.rollNumber)}</td>` +
              `<td style="padding:6px 10px;border:1px solid #e4e4e7;">${escapeHtml(s.name)}</td>` +
              `<td style="padding:6px 10px;border:1px solid #e4e4e7;">${escapeHtml(formatTimeDisplay(s.timestamp))}</td></tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="padding:8px 10px;border:1px solid #e4e4e7;color:#71717a;">No students marked present.</td></tr>`;

  const absentRowsHtml =
    absentStudents.length > 0
      ? absentStudents
          .map(
            (s, i) =>
              `<tr><td style="padding:6px 10px;border:1px solid #e4e4e7;">${i + 1}</td>` +
              `<td style="padding:6px 10px;border:1px solid #e4e4e7;font-family:monospace;">${escapeHtml(s.rollNumber)}</td>` +
              `<td style="padding:6px 10px;border:1px solid #e4e4e7;">${escapeHtml(s.name)}</td></tr>`
          )
          .join('')
      : `<tr><td colspan="3" style="padding:8px 10px;border:1px solid #e4e4e7;color:#059669;">All students present!</td></tr>`;

  const emailHtml = `
    <div style="font-family:Arial,sans-serif;color:#18181b;max-width:680px;margin:0 auto;">
      <h2 style="margin-bottom:4px;color:#1d4ed8;">Panimalar Engineering College — ${escapeHtml(department)}</h2>
      <p style="margin-top:0;color:#52525b;">Daily Attendance Report for <strong>${escapeHtml(date)}</strong> (Submitted by ${escapeHtml(teacherName)})</p>
      <table style="border-collapse:collapse;width:100%;margin:16px 0;background:#f8fafc;">
        <tr>
          <td style="padding:10px;border:1px solid #e4e4e7;"><strong>Total:</strong> ${summary.total}</td>
          <td style="padding:10px;border:1px solid #e4e4e7;color:#059669;"><strong>Present:</strong> ${summary.present}</td>
          <td style="padding:10px;border:1px solid #e4e4e7;color:#dc2626;"><strong>Absent:</strong> ${summary.absent}</td>
          <td style="padding:10px;border:1px solid #e4e4e7;color:#1d4ed8;"><strong>Rate:</strong> ${summary.attendancePercentage}%</td>
        </tr>
      </table>
      <h3 style="color:#dc2626;margin-bottom:6px;">Absent Students (${absentStudents.length})</h3>
      <table style="border-collapse:collapse;width:100%;margin-bottom:18px;font-size:13px;">
        <thead><tr style="background:#fef2f2;"><th style="padding:6px 10px;border:1px solid #e4e4e7;text-align:left;">#</th><th style="padding:6px 10px;border:1px solid #e4e4e7;text-align:left;">Roll No</th><th style="padding:6px 10px;border:1px solid #e4e4e7;text-align:left;">Name</th></tr></thead>
        <tbody>${absentRowsHtml}</tbody>
      </table>
      <h3 style="color:#059669;margin-bottom:6px;">Present Students (${presentStudents.length})</h3>
      <table style="border-collapse:collapse;width:100%;font-size:13px;">
        <thead><tr style="background:#ecfdf5;"><th style="padding:6px 10px;border:1px solid #e4e4e7;text-align:left;">#</th><th style="padding:6px 10px;border:1px solid #e4e4e7;text-align:left;">Roll No</th><th style="padding:6px 10px;border:1px solid #e4e4e7;text-align:left;">Name</th><th style="padding:6px 10px;border:1px solid #e4e4e7;text-align:left;">Time</th></tr></thead>
        <tbody>${presentRowsHtml}</tbody>
      </table>
    </div>
  `.trim();

  return { emailSubject, emailText, emailHtml };
}

/**
 * Business logic for attendance querying, scanning, toggling, offline sync, and n8n HOD reporting.
 */
export function createAttendanceService({
  attendanceRepo = defaultAttendanceRepository,
  studentRepo = defaultStudentRepository,
  fetchImpl = globalThis.fetch,
  n8nConfig = env.n8n
} = {}) {
  return {
    async getAttendanceByDate(dateInput) {
      const date = requireValidDateString(dateInput);
      const records = await attendanceRepo.findByDate(date);
      return { date, records };
    },

    async scanAttendance(payload) {
      const rollNumber = normalizeRollNumber(payload?.rollNumber);
      const date = typeof payload?.date === 'string' ? payload.date.trim() : '';
      if (!rollNumber || !isValidDateString(date)) {
        throw new ValidationError('Valid rollNumber and date (YYYY-MM-DD) are required');
      }

      const method = normalizeMethod(payload?.method, ATTENDANCE_METHOD.BARCODE);
      const checkedInAt = toIsoTimestamp(payload?.timestamp);

      const student = await studentRepo.findByRollNumber(rollNumber);
      if (!student) {
        throw new NotFoundError(`Student ${rollNumber} not found`, {
          payload: { status: SCAN_RESULT_STATUS.UNKNOWN, rollNumber }
        });
      }

      const existing = await attendanceRepo.findOneByDateAndRoll(date, rollNumber);
      if (existing && existing.status === ATTENDANCE_STATUS.PRESENT) {
        return {
          statusCode: 200,
          body: {
            status: SCAN_RESULT_STATUS.ALREADY_MARKED,
            student,
            record: existing
          }
        };
      }

      await attendanceRepo.upsertRecord({
        date,
        rollNumber,
        status: ATTENDANCE_STATUS.PRESENT,
        checkedInAt,
        method
      });

      return {
        statusCode: 201,
        body: {
          status: SCAN_RESULT_STATUS.MARKED,
          student,
          record: {
            date,
            rollNumber,
            status: ATTENDANCE_STATUS.PRESENT,
            timestamp: checkedInAt,
            method
          }
        }
      };
    },

    async toggleAttendance(payload) {
      const rollNumber = normalizeRollNumber(payload?.rollNumber);
      const date = typeof payload?.date === 'string' ? payload.date.trim() : '';
      if (!rollNumber || !isValidDateString(date)) {
        throw new ValidationError('Valid rollNumber and date (YYYY-MM-DD) are required');
      }

      const student = await studentRepo.findByRollNumber(rollNumber);
      if (!student) {
        throw new NotFoundError(`Student ${rollNumber} not found`, {
          payload: {
            error: `Student ${rollNumber} not found`,
            status: SCAN_RESULT_STATUS.UNKNOWN,
            rollNumber
          }
        });
      }

      const status = normalizeStatus(payload?.status);
      const checkedInAt = status === ATTENDANCE_STATUS.PRESENT ? new Date().toISOString() : null;

      await attendanceRepo.upsertRecord({
        date,
        rollNumber,
        status,
        checkedInAt,
        method: ATTENDANCE_METHOD.MANUAL_TOGGLE
      });

      return { date, rollNumber, status, timestamp: checkedInAt };
    },

    async syncAttendance(recordsInput) {
      const records = Array.isArray(recordsInput) ? recordsInput : [];
      if (records.length === 0) {
        return { synced: 0 };
      }

      const validRecords = [];
      for (const rec of records) {
        const rollNumber = normalizeRollNumber(rec?.rollNumber);
        const date = typeof rec?.date === 'string' ? rec.date.trim() : '';
        if (!rollNumber || !isValidDateString(date)) {
          continue;
        }

        const status = normalizeStatus(rec?.status);
        const checkedInAt =
          status === ATTENDANCE_STATUS.PRESENT ? toIsoTimestamp(rec?.timestamp) : null;
        const method = normalizeMethod(rec?.method, ATTENDANCE_METHOD.OFFLINE_SYNC);

        validRecords.push({ date, rollNumber, status, checkedInAt, method });
      }

      if (validRecords.length === 0) {
        return { synced: 0 };
      }

      const synced = await attendanceRepo.syncBatch(validRecords);
      return { synced };
    },

    async sendHodReport(payload) {
      const date = requireValidDateString(payload?.date);
      const webhookUrl = validateWebhookUrl(payload?.webhookUrl || n8nConfig?.webhookUrl);

      const hodEmail =
        (typeof payload?.hodEmail === 'string' ? payload.hodEmail.trim() : '') ||
        n8nConfig?.hodEmail ||
        '';
      const department =
        (typeof payload?.department === 'string' ? payload.department.trim().toUpperCase() : '') ||
        'CSBS';
      const teacherName =
        (typeof payload?.teacherName === 'string' ? payload.teacherName.trim() : '') ||
        'Faculty / Class Advisor';

      const [students, records] = await Promise.all([
        studentRepo.findAll({}),
        attendanceRepo.findByDate(date)
      ]);

      const recordMap = new Map();
      for (const rec of records) {
        recordMap.set(rec.rollNumber, rec);
      }

      const presentStudents = [];
      const absentStudents = [];

      for (const student of students) {
        const rec = recordMap.get(student.rollNumber);
        if (rec?.status === ATTENDANCE_STATUS.PRESENT) {
          presentStudents.push({
            rollNumber: student.rollNumber,
            name: student.name,
            department: student.department || department,
            status: ATTENDANCE_STATUS.PRESENT,
            timestamp: rec.timestamp || null,
            method: rec.method || 'barcode'
          });
        } else {
          absentStudents.push({
            rollNumber: student.rollNumber,
            name: student.name,
            department: student.department || department,
            status: ATTENDANCE_STATUS.ABSENT
          });
        }
      }

      const total = students.length;
      const present = presentStudents.length;
      const absent = absentStudents.length;
      const attendancePercentage = total > 0 ? Math.round((present / total) * 100) : 0;
      const summary = { total, present, absent, attendancePercentage };

      const { emailSubject, emailText, emailHtml } = buildHodEmailContent({
        date,
        department,
        summary,
        presentStudents,
        absentStudents,
        teacherName
      });

      const reportPayload = {
        event: 'attendance.hod_report',
        college: 'Panimalar Engineering College',
        department,
        date,
        hodEmail,
        teacherName,
        generatedAt: new Date().toISOString(),
        summary,
        presentStudents,
        absentStudents,
        emailSubject,
        emailText,
        emailHtml
      };

      const webhookMethod =
        String(payload?.webhookMethod || n8nConfig?.webhookMethod || 'GET')
          .trim()
          .toUpperCase() === 'POST'
          ? 'POST'
          : 'GET';

      const headers = {};
      if (n8nConfig?.webhookSecret) {
        headers['x-webhook-secret'] = n8nConfig.webhookSecret;
      }

      let targetUrl = webhookUrl;
      const fetchOptions = {
        method: webhookMethod,
        headers,
        signal: AbortSignal.timeout(n8nConfig?.timeoutMs || 10000)
      };

      if (webhookMethod === 'GET') {
        const parsedTarget = new URL(webhookUrl);
        parsedTarget.searchParams.set('event', reportPayload.event);
        parsedTarget.searchParams.set('college', reportPayload.college);
        parsedTarget.searchParams.set('department', reportPayload.department);
        parsedTarget.searchParams.set('date', reportPayload.date);
        parsedTarget.searchParams.set('hodEmail', reportPayload.hodEmail);
        parsedTarget.searchParams.set('teacherName', reportPayload.teacherName);
        parsedTarget.searchParams.set('generatedAt', reportPayload.generatedAt);
        parsedTarget.searchParams.set('total', String(summary.total));
        parsedTarget.searchParams.set('present', String(summary.present));
        parsedTarget.searchParams.set('absent', String(summary.absent));
        parsedTarget.searchParams.set('attendancePercentage', String(summary.attendancePercentage));
        parsedTarget.searchParams.set(
          'presentRolls',
          presentStudents.map((s) => s.rollNumber).join(', ')
        );
        parsedTarget.searchParams.set(
          'absentRolls',
          absentStudents.map((s) => s.rollNumber).join(', ')
        );
        parsedTarget.searchParams.set('presentStudents', JSON.stringify(presentStudents));
        parsedTarget.searchParams.set('absentStudents', JSON.stringify(absentStudents));
        parsedTarget.searchParams.set('emailSubject', emailSubject);
        parsedTarget.searchParams.set('emailText', emailText);
        parsedTarget.searchParams.set('emailHtml', emailHtml);
        targetUrl = parsedTarget.toString();
      } else {
        headers['Content-Type'] = 'application/json';
        fetchOptions.body = JSON.stringify(reportPayload);
      }

      let upstreamRes;
      try {
        upstreamRes = await fetchImpl(targetUrl, fetchOptions);
      } catch (err) {
        throw new AppError(`Failed to reach n8n webhook: ${err.message}`, 502, {
          code: 'N8N_UNREACHABLE'
        });
      }

      if (!upstreamRes.ok) {
        const errBody = await upstreamRes.text().catch(() => '');
        throw new AppError(
          `n8n webhook returned HTTP ${upstreamRes.status}${errBody ? `: ${errBody.slice(0, 120)}` : ''}`,
          502,
          { code: 'N8N_UPSTREAM_ERROR' }
        );
      }

      const rawResponse = await upstreamRes.text().catch(() => '');
      let n8nResponse = null;
      if (rawResponse) {
        try {
          n8nResponse = JSON.parse(rawResponse);
        } catch {
          n8nResponse = rawResponse;
        }
      }

      return {
        sent: true,
        date,
        hodEmail: hodEmail || null,
        summary,
        n8nResponse
      };
    }
  };
}

export const attendanceService = createAttendanceService();
