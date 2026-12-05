import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as XLSX from 'xlsx';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { formatCheckInTime, shiftDateString } from '../utils/barcodeParser';
import { loadN8nSettings, mobileApi, saveN8nSettings } from '../services/api';

export default function SummaryScreen({
  theme,
  selectedDate,
  todayDate,
  onChangeDate,
  students,
  attendanceRecords,
  onToggleStatus
}) {
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);

  // n8n HOD Gmail workflow state
  const [hodModalOpen, setHodModalOpen] = useState(false);
  const [sendingHod, setSendingHod] = useState(false);
  const [hodEmail, setHodEmail] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [showWebhookConfig, setShowWebhookConfig] = useState(false);

  useEffect(() => {
    (async () => {
      const saved = await loadN8nSettings();
      setHodEmail(saved.hodEmail);
      setWebhookUrl(saved.webhookUrl);
      setTeacherName(saved.teacherName);
    })();
  }, []);

  const attendanceMap = useMemo(() => {
    const map = new Map();
    for (const r of attendanceRecords) {
      map.set(r.rollNumber, r);
    }
    return map;
  }, [attendanceRecords]);

  const mergedRows = useMemo(() => {
    return students.map((s) => {
      const rec = attendanceMap.get(s.rollNumber);
      const isPresent = rec?.status === 'Present';
      return {
        ...s,
        status: isPresent ? 'Present' : 'Absent',
        timestamp: isPresent ? rec?.timestamp : null,
        method: rec?.method || null
      };
    });
  }, [students, attendanceMap]);

  const stats = useMemo(() => {
    const total = mergedRows.length;
    const present = mergedRows.filter((r) => r.status === 'Present').length;
    const absent = total - present;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, percentage };
  }, [mergedRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedRows.filter((row) => {
      if (filter !== 'All' && row.status !== filter) return false;
      if (!q) return true;
      return (
        row.rollNumber.toLowerCase().includes(q) ||
        row.name.toLowerCase().includes(q)
      );
    });
  }, [mergedRows, filter, search]);

  const handleExportExcel = async () => {
    if (mergedRows.length === 0) return;
    setExporting(true);
    try {
      const presentList = mergedRows.filter((r) => r.status === 'Present');
      const absentList = mergedRows.filter((r) => r.status !== 'Present');

      const sheetData = [
        ['PANIMALAR ENGINEERING COLLEGE — DEPARTMENT OF CSBS'],
        ['Smart Attendance Report'],
        [],
        ['Attendance Date', selectedDate, '', 'Generated At', new Date().toLocaleString()],
        ['Total Students', stats.total, '', 'Attendance %', `${stats.percentage}%`],
        ['Total Present', stats.present, '', 'Total Absent', stats.absent],
        [],
        ['PRESENT STUDENTS'],
        ['S.No', 'Roll Number', 'Student Name', 'Department', 'Status', 'Check-in Time', 'Method'],
        ...(presentList.length > 0
          ? presentList.map((s, idx) => [
              idx + 1,
              s.rollNumber,
              s.name,
              s.department || 'CSBS',
              'Present',
              formatCheckInTime(s.timestamp),
              s.method || 'barcode'
            ])
          : [['—', 'No students marked present', '', '', '', '', '']]),
        [],
        ['ABSENT STUDENTS'],
        ['S.No', 'Roll Number', 'Student Name', 'Department', 'Status'],
        ...(absentList.length > 0
          ? absentList.map((s, idx) => [
              idx + 1,
              s.rollNumber,
              s.name,
              s.department || 'CSBS',
              'Absent'
            ])
          : [['—', 'All students present!', '', '', '']])
      ];

      const ws = XLSX.utils.aoa_to_sheet(sheetData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Attendance_${selectedDate}`);
      const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });

      const outFile = new File(Paths.cache, `CSBS_Attendance_${selectedDate}.xlsx`);
      outFile.write(new Uint8Array(bytes));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(outFile.uri, {
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: `Share Attendance ${selectedDate}`
        });
      } else {
        Alert.alert('Saved', `Report created at ${outFile.uri}`);
      }
    } catch (err) {
      Alert.alert('Export Failed', err?.message || 'Could not export Excel report.');
    } finally {
      setExporting(false);
    }
  };

  const handleSendToHod = async () => {
    if (sendingHod) return;
    setSendingHod(true);
    try {
      await saveN8nSettings({ webhookUrl, hodEmail, teacherName });
      const res = await mobileApi.sendHodReport({
        date: selectedDate,
        hodEmail: hodEmail.trim() || undefined,
        webhookUrl: webhookUrl.trim() || undefined,
        teacherName: teacherName.trim() || undefined,
        department: 'CSBS'
      });

      setHodModalOpen(false);
      const replyText =
        typeof res.n8nResponse === 'string'
          ? res.n8nResponse
          : res.n8nResponse?.message || res.n8nResponse?.status || '';

      Alert.alert(
        'Report Sent to HOD',
        `Date: ${res.date}\nPresent: ${res.summary.present} | Absent: ${res.summary.absent} (${res.summary.attendancePercentage}%)${
          res.hodEmail ? `\nTo: ${res.hodEmail}` : ''
        }${replyText ? `\n\nn8n: ${replyText}` : ''}`
      );
    } catch (err) {
      const msg = err?.message || 'Could not send report to n8n.';
      if (msg.toLowerCase().includes('webhook')) {
        setShowWebhookConfig(true);
        setHodModalOpen(true);
      }
      Alert.alert('Send Failed', msg);
    } finally {
      setSendingHod(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Date Strip */}
      <View style={[styles.topBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <TouchableOpacity
          onPress={() => onChangeDate(shiftDateString(selectedDate, -1))}
          style={[styles.stepBtn, { backgroundColor: theme.surfaceAlt }]}
        >
          <Ionicons name="chevron-back" size={16} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.dateTitle, { color: theme.text }]}>
          {selectedDate === todayDate ? `Today • ${selectedDate}` : selectedDate}
        </Text>
        <TouchableOpacity
          onPress={() => onChangeDate(shiftDateString(selectedDate, 1))}
          style={[styles.stepBtn, { backgroundColor: theme.surfaceAlt }]}
        >
          <Ionicons name="chevron-forward" size={16} color={theme.text} />
        </TouchableOpacity>
      </View>

      {/* Action Buttons: One-Tap Send to HOD (n8n Gmail) + Settings + Export .xlsx */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          disabled={sendingHod || students.length === 0}
          onPress={handleSendToHod}
          activeOpacity={0.8}
          style={[
            styles.actionBtn,
            styles.hodBtn,
            {
              backgroundColor: theme.accent,
              opacity: sendingHod || students.length === 0 ? 0.5 : 1
            }
          ]}
        >
          {sendingHod ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="mail-outline" size={16} color="#FFFFFF" />
          )}
          <Text style={styles.hodBtnText}>
            {sendingHod ? 'Sending...' : 'Send to HOD'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setHodModalOpen(true)}
          activeOpacity={0.8}
          style={[
            styles.settingsIconBtn,
            {
              backgroundColor: theme.card,
              borderColor: theme.border
            }
          ]}
        >
          <Ionicons name="options-outline" size={18} color={theme.text} />
        </TouchableOpacity>

        <TouchableOpacity
          disabled={exporting || students.length === 0}
          onPress={handleExportExcel}
          activeOpacity={0.8}
          style={[
            styles.actionBtn,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
              borderWidth: 1,
              opacity: exporting || students.length === 0 ? 0.45 : 1
            }
          ]}
        >
          <Ionicons name="share-outline" size={16} color={theme.text} />
          <Text style={[styles.exportText, { color: theme.text }]}>
            {exporting ? 'Exporting...' : 'Export .xlsx'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Single-Row Metrics Strip */}
      <View style={[styles.metricsCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <MetricCell label="Total" value={stats.total} color={theme.text} theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <MetricCell label="Present" value={stats.present} color={theme.success} theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <MetricCell label="Absent" value={stats.absent} color={theme.danger} theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <MetricCell label="Rate" value={`${stats.percentage}%`} color={theme.accent} theme={theme} />
      </View>

      {/* Student Attendance List */}
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={[styles.filterBar, { backgroundColor: theme.surfaceAlt }]}>
          {[
            { key: 'All', count: stats.total },
            { key: 'Present', count: stats.present },
            { key: 'Absent', count: stats.absent }
          ].map((item) => {
            const active = filter === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[styles.filterTab, active && { backgroundColor: theme.card }]}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    { color: active ? theme.text : theme.muted }
                  ]}
                >
                  {item.key} ({item.count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.surfaceAlt, borderColor: theme.border }
          ]}
        >
          <Ionicons name="search-outline" size={16} color={theme.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search roll number or name..."
            placeholderTextColor={theme.muted}
            style={[styles.searchInput, { color: theme.text }]}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={theme.muted} />
            </TouchableOpacity>
          )}
        </View>

        {filteredRows.length === 0 ? (
          <Text style={[styles.emptyText, { color: theme.muted }]}>
            {students.length === 0
              ? 'No students enrolled yet. Add or import students in the Students tab.'
              : 'No students match your search.'}
          </Text>
        ) : (
          <View>
            {filteredRows.map((student, idx) => {
              const isPresent = student.status === 'Present';
              return (
                <View
                  key={student.rollNumber}
                  style={[
                    styles.studentRow,
                    idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[styles.rollText, { color: theme.muted }]}>
                      {student.rollNumber}
                    </Text>
                    <Text style={[styles.nameText, { color: theme.text }]} numberOfLines={1}>
                      {student.name}
                    </Text>
                    {isPresent && (
                      <Text style={[styles.timeText, { color: theme.success }]}>
                        {formatCheckInTime(student.timestamp)}
                      </Text>
                    )}
                  </View>

                  <View style={styles.switchCol}>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: isPresent ? theme.success : theme.muted
                      }}
                    >
                      {isPresent ? 'Present' : 'Absent'}
                    </Text>
                    <Switch
                      value={isPresent}
                      onValueChange={(val) =>
                        onToggleStatus(student.rollNumber, val ? 'Present' : 'Absent')
                      }
                      trackColor={{ false: theme.surfaceAlt, true: theme.success }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Send to HOD (n8n -> Gmail) Confirmation Modal */}
      <Modal visible={hodModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <View style={[styles.modalIcon, { backgroundColor: theme.accentSoft }]}>
                <Ionicons name="mail" size={18} color={theme.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: theme.text }]}>
                  Send Report to HOD
                </Text>
                <Text style={[styles.modalSub, { color: theme.muted }]}>
                  Triggers n8n workflow to email Present & Absent lists
                </Text>
              </View>
            </View>

            {/* Report Snapshot */}
            <View
              style={[
                styles.snapshotBox,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border }
              ]}
            >
              <Text style={[styles.snapshotLine, { color: theme.text }]}>
                Date: <Text style={{ fontWeight: '700' }}>{selectedDate}</Text>
              </Text>
              <Text style={[styles.snapshotLine, { color: theme.muted }]}>
                Present: <Text style={{ color: theme.success, fontWeight: '700' }}>{stats.present}</Text>
                {'  •  '}
                Absent: <Text style={{ color: theme.danger, fontWeight: '700' }}>{stats.absent}</Text>
                {'  •  '}
                Total: <Text style={{ color: theme.text, fontWeight: '700' }}>{stats.total}</Text>
              </Text>
            </View>

            <TextInput
              value={hodEmail}
              onChangeText={setHodEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="HOD Gmail (optional if set in .env / n8n)"
              placeholderTextColor={theme.muted}
              style={[
                styles.modalInput,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text }
              ]}
            />

            <TextInput
              value={teacherName}
              onChangeText={setTeacherName}
              placeholder="Faculty / Class Advisor Name (optional)"
              placeholderTextColor={theme.muted}
              style={[
                styles.modalInput,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text }
              ]}
            />

            <TouchableOpacity
              onPress={() => setShowWebhookConfig((v) => !v)}
              style={styles.configToggle}
            >
              <Ionicons name="settings-outline" size={14} color={theme.accent} />
              <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '600' }}>
                {showWebhookConfig ? 'Hide n8n Webhook URL' : 'Configure n8n Webhook URL'}
              </Text>
            </TouchableOpacity>

            {(showWebhookConfig || webhookUrl.length > 0) && (
              <TextInput
                value={webhookUrl}
                onChangeText={setWebhookUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://your-n8n/webhook/hod-attendance"
                placeholderTextColor={theme.muted}
                style={[
                  styles.modalInput,
                  { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text }
                ]}
              />
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                disabled={sendingHod}
                onPress={() => setHodModalOpen(false)}
                style={[styles.modalBtn, { backgroundColor: theme.surfaceAlt }]}
              >
                <Text style={{ color: theme.text, fontWeight: '600', fontSize: 13 }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={sendingHod}
                onPress={handleSendToHod}
                style={[
                  styles.modalBtn,
                  styles.sendConfirmBtn,
                  { backgroundColor: theme.accent, opacity: sendingHod ? 0.65 : 1 }
                ]}
              >
                {sendingHod ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="send" size={14} color="#FFFFFF" />
                )}
                <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 13 }}>
                  {sendingHod ? 'Sending...' : 'Send via n8n'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function MetricCell({ theme, label, value, color }) {
  return (
    <View style={styles.metricCell}>
      <Text style={[styles.metricValue, { color }]}>{value}</Text>
      <Text style={[styles.metricLabel, { color: theme.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    padding: 7
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  dateTitle: { fontSize: 13, fontWeight: '600' },

  actionRow: {
    flexDirection: 'row',
    gap: 8
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 11
  },
  settingsIconBtn: {
    width: 42,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  hodBtn: {},
  hodBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  exportText: { fontSize: 13, fontWeight: '600' },

  metricsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14
  },
  metricCell: { flex: 1, alignItems: 'center' },
  metricValue: { fontSize: 20, fontWeight: '700' },
  metricLabel: { fontSize: 11, fontWeight: '500', marginTop: 2 },
  divider: { width: 1, height: 28 },

  card: { borderRadius: 14, borderWidth: 1, padding: 14 },
  filterBar: { flexDirection: 'row', padding: 4, borderRadius: 10, marginBottom: 10 },
  filterTab: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 7 },
  filterTabText: { fontSize: 12, fontWeight: '600' },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginBottom: 8
  },
  searchInput: { flex: 1, fontSize: 13, padding: 0 },
  emptyText: { textAlign: 'center', fontSize: 13, paddingVertical: 24 },

  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11
  },
  rollText: { fontSize: 11, fontWeight: '600' },
  nameText: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  timeText: { fontSize: 11, fontWeight: '500', marginTop: 2 },
  switchCol: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20
  },
  modalCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 18
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 14
  },
  modalIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  modalSub: { fontSize: 12, marginTop: 2 },
  snapshotBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 11,
    gap: 4,
    marginBottom: 4
  },
  snapshotLine: { fontSize: 12.5 },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
    fontSize: 13
  },
  configToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16
  },
  modalBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10
  },
  sendConfirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7
  }
});
