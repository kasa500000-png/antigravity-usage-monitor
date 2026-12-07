import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { CalibrationPanel } from '../components/CalibrationPanel';
import { GoogleAccountCard } from '../components/GoogleAccountCard';
import type { UsageMonitorState } from '../hooks/useUsageMonitor';

interface Props {
  monitor: UsageMonitorState;
}

const POLL_OPTIONS = [15, 30, 60];

export function SettingsScreen({ monitor }: Props) {
  const [urlInput, setUrlInput] = useState(monitor.settings.bridgeUrl);
  const [tokenInput, setTokenInput] = useState(monitor.settings.authToken);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setUrlInput(monitor.settings.bridgeUrl);
    setTokenInput(monitor.settings.authToken);
  }, [monitor.settings.bridgeUrl, monitor.settings.authToken]);

  const handleSaveAndTest = async () => {
    setTesting(true);
    setTestResult(null);
    const cleanedUrl = urlInput.trim();
    const cleanedToken = tokenInput.trim();
    await monitor.updateSettings({
      bridgeUrl: cleanedUrl,
      authToken: cleanedToken,
    });
    const res = await monitor.testBridgeConnection(cleanedUrl, cleanedToken);
    setTestResult(res);
    setTesting(false);
    if (res.ok) {
      void monitor.refreshNow();
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>동기화 방식</Text>
        <Text style={styles.desc}>
          집 밖(LTE/5G)에서는 Google 클라우드 동기화를, 같은 Wi-Fi 안에서는 로컬 Mac 브릿지 직접 연결을 사용하세요.
        </Text>
        <View style={styles.chipRow}>
          <Pressable
            style={[styles.chip, monitor.settings.connectionMode === 'cloud' && styles.chipActive]}
            onPress={() => {
              void monitor.setConnectionMode('cloud');
            }}
          >
            <Text style={[styles.chipText, monitor.settings.connectionMode === 'cloud' && styles.chipTextActive]}>
              Google 클라우드 동기화
            </Text>
          </Pressable>
          <Pressable
            style={[styles.chip, monitor.settings.connectionMode === 'local' && styles.chipActive]}
            onPress={() => {
              void monitor.setConnectionMode('local');
            }}
          >
            <Text style={[styles.chipText, monitor.settings.connectionMode === 'local' && styles.chipTextActive]}>
              로컬 LAN 브릿지
            </Text>
          </Pressable>
        </View>
      </View>

      <GoogleAccountCard
        session={monitor.cloudSession}
        connectionMode={monitor.settings.connectionMode}
        syncedHostName={monitor.syncedHostName}
        signingIn={monitor.signingIn}
        onSignIn={() => {
          void monitor.signInGoogle();
        }}
        onSignOut={() => {
          void monitor.signOutGoogle();
        }}
      />

      <View style={styles.card}>
        <Text style={styles.title}>Mac 브릿지 연결 (로컬 모드용)</Text>
        <Text style={styles.desc}>
          Mac에서 `npm run bridge` 실행 후 터미널에 표시된 LAN 주소를 입력하세요. (예: http://192.168.0.15:47821)
        </Text>

        <Text style={styles.inputLabel}>브릿지 URL</Text>
        <TextInput
          style={styles.input}
          value={urlInput}
          onChangeText={setUrlInput}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="http://192.168.0.10:47821"
          placeholderTextColor="#64748B"
        />

        <Text style={styles.inputLabel}>인증 토큰 (선택)</Text>
        <TextInput
          style={styles.input}
          value={tokenInput}
          onChangeText={setTokenInput}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="토큰 미사용 시 비워둠"
          placeholderTextColor="#64748B"
        />

        <Pressable style={styles.primaryBtn} onPress={handleSaveAndTest} disabled={testing}>
          <Text style={styles.primaryBtnText}>{testing ? '연결 확인 중...' : '저장 및 연결 테스트'}</Text>
        </Pressable>

        {testResult ? (
          <Text style={[styles.resultText, { color: testResult.ok ? '#4ADE80' : '#FCA5A5' }]}>
            {testResult.message}
          </Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>알림 및 갱신 주기</Text>

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.switchLabel}>부족/리셋 팝업 알림</Text>
            <Text style={styles.switchSub}>남은 양 20%·10% 이하 및 리셋 시 상단 팝업</Text>
          </View>
          <Switch
            value={monitor.settings.lowQuotaAlertsEnabled}
            onValueChange={(value) => {
              void monitor.updateSettings({ lowQuotaAlertsEnabled: value });
            }}
            trackColor={{ false: '#334155', true: '#2563EB' }}
            thumbColor="#F8FAFC"
          />
        </View>

        <Text style={styles.inputLabel}>갱신 주기</Text>
        <View style={styles.chipRow}>
          {POLL_OPTIONS.map((sec) => {
            const active = monitor.settings.pollingIntervalSec === sec;
            return (
              <Pressable
                key={sec}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => {
                  void monitor.updateSettings({ pollingIntervalSec: sec });
                }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{sec}초</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <CalibrationPanel
        currentPlanTier={monitor.snapshot?.planTier || 'pro'}
        onApplyCalibration={monitor.applyCalibration}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: '#131A26',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 10,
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
  inputLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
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
  primaryBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  resultText: {
    fontSize: 13,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  switchTextWrap: {
    flex: 1,
  },
  switchLabel: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  switchSub: {
    color: '#8B98B0',
    fontSize: 12,
    marginTop: 2,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#232D40',
    backgroundColor: '#0F1520',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#3B82F6',
  },
  chipText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
});
