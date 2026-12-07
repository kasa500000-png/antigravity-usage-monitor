import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CloudAccountSession, ConnectionMode } from '../types/usage';

interface Props {
  session: CloudAccountSession | null;
  connectionMode: ConnectionMode;
  syncedHostName: string | null;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function GoogleAccountCard({
  session,
  connectionMode,
  syncedHostName,
  signingIn,
  onSignIn,
  onSignOut,
}: Props) {
  if (session) {
    return (
      <View style={styles.compactCard}>
        <View style={styles.compactLeft}>
          <View style={styles.liveDot} />
          <View style={styles.accountInfo}>
            <Text style={styles.emailText} numberOfLines={1}>
              {session.email || session.displayName || session.uid}
            </Text>
            <Text style={styles.metaText} numberOfLines={1}>
              {connectionMode === 'cloud'
                ? syncedHostName
                  ? `클라우드 동기화 · ${syncedHostName}`
                  : '클라우드 동기화 활성 (데이터 대기 중)'
                : '로컬 Mac 브릿지 모드 사용 중'}
            </Text>
          </View>
        </View>
        <Pressable style={styles.signOutBtn} onPress={onSignOut}>
          <Text style={styles.signOutText}>로그아웃</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={styles.title}>Google 계정 연동</Text>
          <Text style={styles.subtitle}>
            {connectionMode === 'cloud'
              ? '클라우드 동기화 활성 (LTE/5G 외부 접속 가능)'
              : '현재 로컬 Mac 브릿지 모드 사용 중'}
          </Text>
        </View>
        <View style={[styles.pill, styles.pillIdle]}>
          <Text style={[styles.pillText, styles.pillTextIdle]}>미연결</Text>
        </View>
      </View>

      <View style={styles.signInWrap}>
        <Text style={styles.helperText}>
          Google 계정으로 로그인하면 Mac과 동일한 계정 기준으로 5시간·주간 잔량과 상단 알림바가 자동 동기화됩니다.
        </Text>
        <Pressable style={styles.googleBtn} onPress={onSignIn} disabled={signingIn}>
          <Text style={styles.googleBtnText}>
            {signingIn ? 'Google 로그인 중...' : 'Google 계정으로 로그인'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  compactCard: {
    backgroundColor: '#0E1726',
    borderColor: '#1E3A2F',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  compactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  liveDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#22C55E',
  },
  card: {
    backgroundColor: '#121926',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    color: '#8B98B0',
    fontSize: 12,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  pillIdle: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pillTextIdle: {
    color: '#94A3B8',
  },
  accountInfo: {
    flex: 1,
    gap: 2,
  },
  emailText: {
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '700',
  },
  metaText: {
    color: '#86EFAC',
    fontSize: 11.5,
  },
  signOutBtn: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  signOutText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  signInWrap: {
    gap: 10,
  },
  helperText: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 18,
  },
  googleBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  googleBtnText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },
});
