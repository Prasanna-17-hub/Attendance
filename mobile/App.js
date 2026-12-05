import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  getCurrentApiUrl,
  loadSavedApiUrl,
  mobileApi,
  saveApiUrl
} from './src/services/api';
import { extractRollNumber, getLocalDateString } from './src/utils/barcodeParser';
import ScannerScreen from './src/components/ScannerScreen';
import SummaryScreen from './src/components/SummaryScreen';
import RosterScreen from './src/components/RosterScreen';
import LaunchScreen from './src/components/LaunchScreen';

const THEMES = {
  dark: {
    bg: '#09090B',
    card: '#131316',
    surfaceAlt: '#1C1C21',
    border: '#27272A',
    text: '#FAFAFA',
    muted: '#A1A1AA',
    accent: '#2563EB',
    accentSoft: 'rgba(37, 99, 235, 0.16)',
    success: '#10B981',
    warning: '#F59E0B',
    danger: '#EF4444'
  },
  light: {
    bg: '#F4F4F5',
    card: '#FFFFFF',
    surfaceAlt: '#F4F4F5',
    border: '#E4E4E7',
    text: '#09090B',
    muted: '#71717A',
    accent: '#2563EB',
    accentSoft: '#EFF6FF',
    success: '#059669',
    warning: '#D97706',
    danger: '#DC2626'
  }
};

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

function MainApp() {
  const insets = useSafeAreaInsets();
  const todayDate = getLocalDateString();
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState('scanner');
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [students, setStudents] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [prefillRoll, setPrefillRoll] = useState('');
  const [toast, setToast] = useState(null);

  const [dbStatus, setDbStatus] = useState({
    connected: false,
    database: 'Smart_Attendance',
    error: null
  });
  const [isLaunching, setIsLaunching] = useState(true);
  const [launchStatusText, setLaunchStatusText] = useState('Initializing Smart Attendance...');
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [apiUrlInput, setApiUrlInput] = useState(getCurrentApiUrl());

  const toastTimerRef = useRef(null);
  const hasLaunchedRef = useRef(false);
  const theme = darkMode ? THEMES.dark : THEMES.light;

  const topSafePadding = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 12
  );
  const bottomSafePadding = Math.max(insets.bottom, 12);

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const refreshAllFromBackend = useCallback(async (dateToLoad) => {
    const health = await mobileApi.checkHealth();
    if (!health?.ok) {
      setDbStatus({
        connected: false,
        database: 'Smart_Attendance',
        error: health?.error || 'Backend unreachable'
      });
      return;
    }

    setDbStatus({
      connected: true,
      database: health.database || 'Smart_Attendance',
      error: null
    });

    const [stuRes, attRes] = await Promise.all([
      mobileApi.fetchStudents(''),
      mobileApi.fetchAttendanceByDate(dateToLoad)
    ]);

    if (Array.isArray(stuRes?.students)) {
      setStudents(stuRes.students);
    }
    if (Array.isArray(attRes?.records)) {
      setAttendanceRecords(attRes.records);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!hasLaunchedRef.current) {
        hasLaunchedRef.current = true;
        setLaunchStatusText('Initializing scanner...');
        const savedUrl = await loadSavedApiUrl();
        if (active) setApiUrlInput(savedUrl);

        setTimeout(() => {
          if (active) setLaunchStatusText('Connecting to Smart_Attendance...');
        }, 700);

        await Promise.all([
          refreshAllFromBackend(selectedDate),
          new Promise((resolve) => setTimeout(resolve, 2200))
        ]);
        if (active) {
          setLaunchStatusText('Ready to scan');
          setIsLaunching(false);
        }
      } else {
        await refreshAllFromBackend(selectedDate);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshAllFromBackend, selectedDate]);

  const handleMarkRollNumber = useCallback(
    async (rawInput, method = 'barcode') => {
      const extracted = extractRollNumber(rawInput);
      if (!extracted) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        setLastFeedback({
          status: 'invalid',
          rollNumber: rawInput,
          rawText: rawInput,
          eventId: Date.now()
        });
        showToast('Invalid roll number format', 'error');
        return;
      }

      try {
        const res = await mobileApi.scanAttendance({
          rollNumber: extracted,
          date: selectedDate,
          timestamp: new Date().toISOString(),
          method
        });

        const eventId = Date.now();
        if (res.status === 'marked') {
          Vibration.vibrate(100);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setLastFeedback({ ...res, rollNumber: extracted, eventId });
          showToast(`${res.student.name} marked Present`, 'success');
          refreshAllFromBackend(selectedDate);
        } else if (res.status === 'already_marked') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          setLastFeedback({ ...res, rollNumber: extracted, eventId });
          showToast(`Already marked Present for ${selectedDate}`, 'warning');
        } else if (res.status === 'unknown') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
          setLastFeedback({ ...res, rollNumber: extracted, eventId });
          showToast(`${extracted} not in roster`, 'error');
        }
      } catch (err) {
        showToast(`Backend error: ${err.message}`, 'error');
      }
    },
    [selectedDate, showToast, refreshAllFromBackend]
  );

  const handleToggleStatus = useCallback(
    async (rollNumber, status) => {
      try {
        await mobileApi.updateAttendanceStatus({ rollNumber, date: selectedDate, status });
        showToast(`${rollNumber} marked ${status}`, status === 'Present' ? 'success' : 'warning');
        refreshAllFromBackend(selectedDate);
      } catch (err) {
        showToast(`Failed: ${err.message}`, 'error');
      }
    },
    [selectedDate, showToast, refreshAllFromBackend]
  );

  const handleAddStudent = async (student) => {
    try {
      await mobileApi.createOrUpdateStudent(student);
      showToast(`Saved ${student.rollNumber}`, 'success');
      refreshAllFromBackend(selectedDate);
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'error');
    }
  };

  const handleBulkImport = async (rows) => {
    try {
      const res = await mobileApi.bulkImportStudents(rows);
      showToast(`Imported ${res.imported} student(s)`, 'success');
      refreshAllFromBackend(selectedDate);
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error');
    }
  };

  const handleDeleteStudent = async (rollNumber) => {
    try {
      await mobileApi.deleteStudent(rollNumber);
      showToast(`Removed ${rollNumber}`, 'warning');
      refreshAllFromBackend(selectedDate);
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  };

  const handleClearRoster = async () => {
    try {
      await mobileApi.clearStudents();
      setStudents([]);
      setAttendanceRecords([]);
      showToast('Roster cleared', 'warning');
    } catch (err) {
      showToast(`Clear failed: ${err.message}`, 'error');
    }
  };

  const handleSaveServerUrl = async () => {
    await saveApiUrl(apiUrlInput);
    setServerModalOpen(false);
    await refreshAllFromBackend(selectedDate);
  };

  const presentCount = attendanceRecords.filter((r) => r.status === 'Present').length;

  if (isLaunching) {
    return (
      <LaunchScreen
        theme={theme}
        darkMode={darkMode}
        statusText={launchStatusText}
      />
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={darkMode ? 'light' : 'dark'} translucent />

      {/* Clean Minimal Top App Bar */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.bg,
            borderBottomColor: theme.border,
            paddingTop: topSafePadding + 8
          }
        ]}
      >
        <View style={styles.brandTextWrap}>
          <Text style={[styles.brandTitle, { color: theme.text }]} numberOfLines={1}>
            Smart Attendance
          </Text>
          <Text style={[styles.brandSub, { color: theme.muted }]} numberOfLines={1}>
            CSBS • Panimalar Engg. College
          </Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={() => setServerModalOpen(true)}
            activeOpacity={0.7}
            style={[
              styles.iconActionBtn,
              { backgroundColor: theme.card, borderColor: theme.border }
            ]}
          >
            <View
              style={[
                styles.dbDot,
                { backgroundColor: dbStatus.connected ? theme.success : theme.warning }
              ]}
            />
            <Text style={[styles.dbText, { color: theme.text }]}>
              {dbStatus.connected ? 'Synced' : 'Offline'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setDarkMode((d) => !d)}
            activeOpacity={0.7}
            style={[
              styles.themeBtn,
              { backgroundColor: theme.card, borderColor: theme.border }
            ]}
          >
            <Ionicons
              name={darkMode ? 'sunny-outline' : 'moon-outline'}
              size={17}
              color={theme.text}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Subtle Toast */}
      {toast && (
        <View
          style={[
            styles.toast,
            {
              backgroundColor:
                toast.type === 'success'
                  ? '#18181B'
                  : toast.type === 'warning'
                  ? '#F59E0B'
                  : '#DC2626',
              borderColor: toast.type === 'success' ? '#10B981' : 'transparent',
              borderWidth: toast.type === 'success' ? 1 : 0
            }
          ]}
        >
          <Text
            style={{
              color: toast.type === 'warning' ? '#09090B' : '#FAFAFA',
              fontSize: 12,
              fontWeight: '600'
            }}
          >
            {toast.message}
          </Text>
        </View>
      )}

      {/* Main Content */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {activeTab === 'scanner' ? (
          <View style={styles.scannerPage}>
            {!dbStatus.connected && (
              <TouchableOpacity
                onPress={() => setServerModalOpen(true)}
                style={[
                  styles.offlineBanner,
                  { backgroundColor: theme.card, borderColor: theme.warning }
                ]}
              >
                <Ionicons name="cloud-offline-outline" size={16} color={theme.warning} />
                <Text style={[styles.offlineBannerText, { color: theme.text }]}>
                  Database offline ({getCurrentApiUrl()}). Tap to configure server IP.
                </Text>
              </TouchableOpacity>
            )}

            <ScannerScreen
              theme={theme}
              selectedDate={selectedDate}
              todayDate={todayDate}
              onChangeDate={setSelectedDate}
              onMarkRollNumber={handleMarkRollNumber}
              lastFeedback={lastFeedback}
              onDismissFeedback={() => setLastFeedback(null)}
              onQuickAddRoll={(roll) => {
                setPrefillRoll(roll);
                setActiveTab('roster');
              }}
            />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollBody}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!dbStatus.connected && (
              <TouchableOpacity
                onPress={() => setServerModalOpen(true)}
                style={[
                  styles.offlineBanner,
                  { backgroundColor: theme.card, borderColor: theme.warning }
                ]}
              >
                <Ionicons name="cloud-offline-outline" size={16} color={theme.warning} />
                <Text style={[styles.offlineBannerText, { color: theme.text }]}>
                  Database offline ({getCurrentApiUrl()}). Tap to configure server IP.
                </Text>
              </TouchableOpacity>
            )}

            {activeTab === 'summary' && (
              <SummaryScreen
                theme={theme}
                selectedDate={selectedDate}
                todayDate={todayDate}
                onChangeDate={setSelectedDate}
                students={students}
                attendanceRecords={attendanceRecords}
                onToggleStatus={handleToggleStatus}
              />
            )}

            {activeTab === 'roster' && (
              <RosterScreen
                theme={theme}
                students={students}
                prefillRoll={prefillRoll}
                onAddStudent={handleAddStudent}
                onBulkImport={handleBulkImport}
                onDeleteStudent={handleDeleteStudent}
                onClearRoster={handleClearRoster}
              />
            )}
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      {/* Clean Native-Style Bottom Tab Bar */}
      <View
        style={[
          styles.bottomNav,
          {
            backgroundColor: theme.card,
            borderTopColor: theme.border,
            paddingBottom: bottomSafePadding
          }
        ]}
      >
        {[
          { key: 'scanner', label: 'Scan', icon: 'scan-outline', activeIcon: 'scan' },
          {
            key: 'summary',
            label: `Attendance${presentCount > 0 ? ` (${presentCount})` : ''}`,
            icon: 'bar-chart-outline',
            activeIcon: 'bar-chart'
          },
          {
            key: 'roster',
            label: `Students${students.length > 0 ? ` (${students.length})` : ''}`,
            icon: 'people-outline',
            activeIcon: 'people'
          }
        ].map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.7}
              style={styles.navItem}
            >
              <Ionicons
                name={active ? tab.activeIcon : tab.icon}
                size={21}
                color={active ? theme.accent : theme.muted}
              />
              <Text
                style={[
                  styles.navLabel,
                  { color: active ? theme.accent : theme.muted }
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Server URL Config Modal */}
      <Modal visible={serverModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Server Connection</Text>
            <Text style={[styles.modalSub, { color: theme.muted }]}>
              Enter your PC's Wi-Fi IP running the backend on port 5000 (e.g.
              http://10.173.51.77:5000/api).
            </Text>
            <TextInput
              value={apiUrlInput}
              onChangeText={setApiUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="http://10.173.51.77:5000/api"
              placeholderTextColor={theme.muted}
              style={[
                styles.modalInput,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text }
              ]}
            />
            {dbStatus.error && (
              <Text style={{ color: theme.danger, fontSize: 11, marginTop: 6 }}>
                {dbStatus.error}
              </Text>
            )}
            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setServerModalOpen(false)}
                style={[styles.modalBtn, { backgroundColor: theme.surfaceAlt }]}
              >
                <Text style={{ color: theme.text, fontWeight: '600', fontSize: 13 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveServerUrl}
                style={[styles.modalBtn, { backgroundColor: theme.accent }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 13 }}>
                  Connect
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10
  },
  brandTextWrap: { flex: 1 },
  brandTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  brandSub: { fontSize: 12, fontWeight: '400', marginTop: 1 },

  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1
  },
  dbDot: { width: 7, height: 7, borderRadius: 4 },
  dbText: { fontSize: 12, fontWeight: '600' },
  themeBtn: {
    padding: 7,
    borderRadius: 10,
    borderWidth: 1
  },

  toast: {
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center'
  },
  scrollBody: { padding: 16, paddingBottom: 24 },
  scannerPage: { flex: 1, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10 },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginBottom: 12
  },
  offlineBannerText: { flex: 1, fontSize: 12, fontWeight: '500' },

  bottomNav: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    paddingHorizontal: 8
  },
  navItem: { flex: 1, alignItems: 'center', gap: 4 },
  navLabel: { fontSize: 11, fontWeight: '600' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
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
  modalTitle: { fontSize: 16, fontWeight: '700' },
  modalSub: { fontSize: 12, marginTop: 6, lineHeight: 17 },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
    fontSize: 13
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14
  },
  modalBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 }
});
