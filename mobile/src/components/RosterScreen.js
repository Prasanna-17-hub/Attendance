import React, { useEffect, useState } from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as XLSX from 'xlsx';

export default function RosterScreen({
  theme,
  students,
  prefillRoll,
  onAddStudent,
  onBulkImport,
  onDeleteStudent,
  onClearRoster
}) {
  const [rollNumber, setRollNumber] = useState(prefillRoll || '');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('CSBS');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (prefillRoll) {
      setRollNumber(prefillRoll);
    }
  }, [prefillRoll]);

  const handleSave = async () => {
    if (!rollNumber.trim() || !name.trim()) {
      Alert.alert('Missing Details', 'Enter both Roll Number and Student Name.');
      return;
    }
    setBusy(true);
    try {
      await onAddStudent({
        rollNumber: rollNumber.trim().toUpperCase(),
        name: name.trim(),
        department: (department || 'CSBS').trim().toUpperCase()
      });
      setRollNumber('');
      setName('');
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [
          'text/csv',
          'text/comma-separated-values',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          '*/*'
        ],
        copyToCacheDirectory: true
      });

      if (picked.canceled || !picked.assets?.[0]?.uri) return;
      setBusy(true);

      const fileObj = new File(picked.assets[0].uri);
      const buffer = await fileObj.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

      const normalized = rawRows.map((row) => {
        const keys = Object.keys(row);
        const findVal = (candidates) => {
          const matchedKey = keys.find((k) =>
            candidates.includes(k.trim().toLowerCase().replace(/[^a-z0-9]/g, ''))
          );
          return matchedKey ? row[matchedKey] : '';
        };
        return {
          rollNumber: String(
            findVal(['rollnumber', 'rollno', 'roll', 'regno', 'registernumber'])
          ).trim(),
          name: String(findVal(['name', 'studentname', 'fullname'])).trim(),
          department: String(findVal(['department', 'dept']) || 'CSBS').trim().toUpperCase()
        };
      });

      await onBulkImport(normalized);
    } catch (err) {
      Alert.alert('Import Error', err?.message || 'Failed to parse CSV/Excel file.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return s.rollNumber.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
  });

  return (
    <View style={styles.container}>
      {/* Add Student Form */}
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Add Student</Text>
        <View style={styles.formGap}>
          <TextInput
            value={rollNumber}
            onChangeText={setRollNumber}
            placeholder="Roll Number (e.g. 2023PECCB246)"
            placeholderTextColor={theme.muted}
            autoCapitalize="characters"
            style={[
              styles.input,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text }
            ]}
          />
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Student Name"
            placeholderTextColor={theme.muted}
            style={[
              styles.input,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text }
            ]}
          />
          <View style={styles.rowGap}>
            <TextInput
              value={department}
              onChangeText={setDepartment}
              placeholder="Department"
              placeholderTextColor={theme.muted}
              autoCapitalize="characters"
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  color: theme.text
                }
              ]}
            />
            <TouchableOpacity
              disabled={busy}
              onPress={handleSave}
              style={[styles.saveBtn, { backgroundColor: theme.accent, opacity: busy ? 0.6 : 1 }]}
            >
              <Text style={styles.saveBtnText}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Bulk Import CSV/XLSX */}
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.importRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 2 }]}>
              Import CSV / Excel
            </Text>
            <Text style={[styles.subText, { color: theme.muted }]}>
              Columns: rollNumber, name, department
            </Text>
          </View>
          <TouchableOpacity
            disabled={busy}
            onPress={handleImportFile}
            style={[styles.importBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
          >
            <Ionicons name="document-text-outline" size={16} color={theme.text} />
            <Text style={[styles.importBtnText, { color: theme.text }]}>Choose File</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Roster List */}
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.listHeader}>
          <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 0 }]}>
            Students ({students.length})
          </Text>
          {students.length > 0 && (
            <TouchableOpacity
              onPress={() =>
                Alert.alert('Clear Roster', 'Remove all students and attendance records?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Clear All', style: 'destructive', onPress: onClearRoster }
                ])
              }
            >
              <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '600' }}>Clear All</Text>
            </TouchableOpacity>
          )}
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
            placeholder="Filter students..."
            placeholderTextColor={theme.muted}
            style={[styles.searchInput, { color: theme.text }]}
          />
        </View>

        {filtered.length === 0 ? (
          <Text style={[styles.emptyText, { color: theme.muted }]}>
            No students enrolled yet.
          </Text>
        ) : (
          filtered.map((s, idx) => (
            <View
              key={s.rollNumber}
              style={[
                styles.studentItem,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rollText, { color: theme.muted }]}>{s.rollNumber}</Text>
                <Text style={[styles.nameText, { color: theme.text }]}>{s.name}</Text>
              </View>
              <TouchableOpacity onPress={() => onDeleteStudent(s.rollNumber)} hitSlop={8}>
                <Ionicons name="trash-outline" size={18} color={theme.danger} />
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  subText: { fontSize: 12 },
  formGap: { gap: 9 },
  rowGap: { flexDirection: 'row', gap: 9 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14
  },
  saveBtn: {
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 10
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  importRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10
  },
  importBtnText: { fontSize: 13, fontWeight: '600' },

  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginBottom: 6
  },
  searchInput: { flex: 1, fontSize: 13, padding: 0 },
  emptyText: { textAlign: 'center', fontSize: 13, paddingVertical: 20 },
  studentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10
  },
  rollText: { fontSize: 11, fontWeight: '600' },
  nameText: { fontSize: 14, fontWeight: '600', marginTop: 2 }
});
