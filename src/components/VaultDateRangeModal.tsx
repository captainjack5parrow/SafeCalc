import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  defaultCustomDateRange,
  formatShortDate,
  type VaultCustomDateRange,
} from '../services/vaultFilter';

type Props = {
  visible: boolean;
  accentColor: string;
  initialRange?: VaultCustomDateRange;
  onClose: () => void;
  onApply: (range: VaultCustomDateRange) => void;
};

type PickTarget = 'from' | 'to' | null;

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

const VaultDateRangeModal = ({
  visible,
  accentColor,
  initialRange,
  onClose,
  onApply,
}: Props) => {
  const insets = useSafeAreaInsets();
  const defaults = initialRange ?? defaultCustomDateRange();
  const [fromDate, setFromDate] = useState(new Date(defaults.fromMs));
  const [toDate, setToDate] = useState(new Date(defaults.toMs));
  const [pickTarget, setPickTarget] = useState<PickTarget>(null);

  useEffect(() => {
    if (visible) {
      const range = initialRange ?? defaultCustomDateRange();
      setFromDate(new Date(range.fromMs));
      setToDate(new Date(range.toMs));
      setPickTarget(null);
    }
  }, [visible, initialRange]);

  const apply = () => {
    const fromMs = startOfDay(fromDate).getTime();
    const toMs = endOfDay(toDate).getTime();
    if (fromMs > toMs) {
      onApply({ fromMs: toMs, toMs: fromMs });
    } else {
      onApply({ fromMs, toMs });
    }
    onClose();
  };

  const onPickerChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setPickTarget(null);
    }
    if (event.type === 'dismissed' || !date) {
      return;
    }
    if (pickTarget === 'from') {
      setFromDate(date);
    } else if (pickTarget === 'to') {
      setToDate(date);
    }
  };

  if (!visible) {
    return null;
  }

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text style={styles.title}>Custom date range</Text>
          <Text style={styles.sub}>Show items added between these dates.</Text>

          <Pressable
            style={styles.row}
            onPress={() => setPickTarget('from')}
          >
            <Text style={styles.rowLabel}>From</Text>
            <Text style={[styles.rowValue, { color: accentColor }]}>
              {formatShortDate(startOfDay(fromDate).getTime())}
            </Text>
          </Pressable>

          <Pressable
            style={styles.row}
            onPress={() => setPickTarget('to')}
          >
            <Text style={styles.rowLabel}>To</Text>
            <Text style={[styles.rowValue, { color: accentColor }]}>
              {formatShortDate(endOfDay(toDate).getTime())}
            </Text>
          </Pressable>

          {pickTarget ? (
            <DateTimePicker
              value={pickTarget === 'from' ? fromDate : toDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={onPickerChange}
              maximumDate={pickTarget === 'from' ? toDate : new Date()}
              minimumDate={pickTarget === 'to' ? fromDate : undefined}
            />
          ) : null}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={apply}
              style={[styles.applyBtn, { backgroundColor: accentColor }]}
            >
              <Text style={styles.applyText}>Apply</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#1c1c1e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  title: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },
  sub: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 15,
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  rowLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
    fontWeight: '600',
  },
  rowValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
  },
  cancelText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  applyBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  applyText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});

export default VaultDateRangeModal;
