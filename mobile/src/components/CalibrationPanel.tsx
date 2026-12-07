import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PlanTier } from '../types/usage';

interface Props {
  currentPlanTier: string;
  onApplyCalibration: (planTier: PlanTier, remainingPercent: number | null) => Promise<void>;
}

const PLAN_OPTIONS: Array<{ id: PlanTier; label: string }> = [
  { id: 'free', label: 'Free / Plus' },
  { id: 'pro', label: 'AI Pro' },
  { id: 'ultra', label: 'AI Ultra' },
];

export function CalibrationPanel({ currentPlanTier, onApplyCalibration }: Props) {
  const normalizedInitial: PlanTier =
    currentPlanTier === 'free' || currentPlanTier === 'ultra' ? currentPlanTier : 'pro';
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>(normalizedInitial);
  const [remainInput, setRemainInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      const parsed = remainInput.trim() === '' ? null : Number(remainInput.trim());
      if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0 || parsed > 100)) {
        setStatusMessage('남은 비율은 0~100 사이 숫자로 입력하세요.');
        return;
      }
      await onApplyCalibration(selectedPlan, parsed);
      setStatusMessage('Mac 브릿지에 보정값이 저장되었습니다.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      await onApplyCalibration(selectedPlan, null);
      setRemainInput('');
      setStatusMessage('보정이 초기화되었습니다.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : '초기화에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>플랜 및 사용량 기준치 보정</Text>
      <Text style={styles.desc}>
        Antigravity App 설정 화면에서 확인한 현재 남은 %를 입력하면 이후 토큰 사용량을 반영해 실시간으로 차감 계산합니다.
      </Text>

      <View style={styles.planRow}>
        {PLAN_OPTIONS.map((opt) => {
          const active = selectedPlan === opt.id;
          return (
            <Pressable
              key={opt.id}
              style={[styles.planChip, active && styles.planChipActive]}
              onPress={() => setSelectedPlan(opt.id)}
            >
              <Text style={[styles.planChipText, active && styles.planChipTextActive]}>{opt.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <TextInput
        style={styles.input}
        value={remainInput}
        onChangeText={setRemainInput}
        keyboardType="numeric"
        placeholder="현재 남은 사용량 % (비워두면 플랜만 변경)"
        placeholderTextColor="#64748B"
      />

      <View style={styles.btnRow}>
        <Pressable style={styles.primaryBtn} onPress={handleSave} disabled={saving}>
          <Text style={styles.primaryBtnText}>{saving ? '적용 중...' : '보정 적용'}</Text>
        </Pressable>
        <Pressable style={styles.secondaryBtn} onPress={handleReset} disabled={saving}>
          <Text style={styles.secondaryBtnText}>초기화</Text>
        </Pressable>
      </View>

      {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#131A26',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  title: {
    color: '#F1F5F9',
    fontSize: 16,
    fontWeight: '700',
  },
  desc: {
    color: '#8B98B0',
    fontSize: 12,
    lineHeight: 18,
  },
  planRow: {
    flexDirection: 'row',
    gap: 8,
  },
  planChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#232D40',
    backgroundColor: '#0F1520',
    alignItems: 'center',
  },
  planChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#3B82F6',
  },
  planChipText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  planChipTextActive: {
    color: '#FFFFFF',
  },
  input: {
    backgroundColor: '#0F1520',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#F8FAFC',
    fontSize: 14,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    flex: 2,
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#1D283B',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '600',
  },
  statusText: {
    color: '#93C5FD',
    fontSize: 12,
  },
});
