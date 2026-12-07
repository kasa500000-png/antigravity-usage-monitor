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
        <View style={[styles.pill, session ? styles.pillConnected : styles.pillIdle]}>
          <Text style={[styles.pillText, session ? styles.pillTextConnected : styles.pillTextIdle]}>
            {session ? '연동됨' : '미연결'}
          </Text>
        </View>
      </View>

      {session ? (
        <View style={styles.accountBox}>
          <View style={styles.accountInfo}>
            <Text style={styles.emailText}>{session.email || session.displayName || session.uid}</Text>
            <Text style={styles.metaText}>
              {syncedHostName ? `동기화 PC: ${syncedHostName}` : 'Mac 브릿지(localhost:47821/cloud-login) 데이터 대기'}
            </Text>
          </View>
          <Pressable style={styles.signOutBtn} onPress={onSignOut}>
            <Text style={styles.signOutText}>로그아웃</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.signInWrap}>
          <Text style={styles.helperText}>
            Google 계정으로 로그인하면 Mac과 동일한 계정 기준으로 사용량과 상단 알림바가 자동 동기화됩니다.
          </Text>
          <Pressable style={styles.googleBtn} onPress={onSignIn} disabled={signingIn}>
            <Text style={styles.googleBtnText}>
              {signingIn ? 'Google 로그인 중...' : 'Google 계정으로 로그인'}
            </Text>
          </Pressable>
        </View>
      )}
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
  pillConnected: {
    backgroundColor: '#052E16',
    borderColor: '#166534',
  },
  pillIdle: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pillTextConnected: {
    color: '#4ADE80',
  },
  pillTextIdle: {
    color: '#94A3B8',
  },
  accountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#0F1520',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  accountInfo: {
    flex: 1,
    gap: 3,
  },
  emailText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '700',
  },
  metaText: {
    color: '#94A3B8',
    fontSize: 12,
  },
  signOutBtn: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
