import React from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { UsageSnapshot } from '../types/usage';
import { formatOngoingNotification } from '../utils/notificationFormatter';

interface Props {
  snapshot: UsageSnapshot | null;
  ongoingBarEnabled: boolean;
  nativeNotificationAvailable: boolean;
  notificationPermissionGranted: boolean;
  iosLiveActivityAvailable: boolean;
  loading: boolean;
  onToggleOngoingBar: (enabled: boolean) => void;
  onRequestNotificationPermission: () => void;
  onRefreshNow: () => void;
}

export function NotificationPreviewCard({
  snapshot,
  ongoingBarEnabled,
  nativeNotificationAvailable,
  notificationPermissionGranted,
  iosLiveActivityAvailable,
  loading,
  onToggleOngoingBar,
  onRequestNotificationPermission,
  onRefreshNow,
}: Props) {
  const formatted = snapshot ? formatOngoingNotification(snapshot) : null;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextWrap}>
          <Text style={styles.title}>상단 알림바 / 실시간 현황</Text>
          <Text style={styles.subtitle}>
            {Platform.OS === 'ios'
              ? 'iOS Live Activity 및 임계치 알림 팝업'
              : formatted?.isMultiAgent
                ? 'Android 상단 멀티 에이전트 5h·주간 막대 알림바'
                : 'Android 상단 5시간·주간 분리 막대 알림바'}
          </Text>
        </View>
        <Switch
          value={ongoingBarEnabled}
          onValueChange={onToggleOngoingBar}
          trackColor={{ false: '#334155', true: '#2563EB' }}
          thumbColor="#F8FAFC"
        />
      </View>

      <View style={styles.previewBox}>
        <View style={styles.previewHeader}>
          <Text style={styles.previewApp}>Antigravity Usage Monitor</Text>
          <Text style={styles.previewTag}>{ongoingBarEnabled ? '상단 고정 중' : '일시 중지'}</Text>
        </View>

        {formatted ? (
          formatted.isMultiAgent ? (
            <View style={styles.dualBarsWrap}>
              {Platform.OS !== 'ios' ? (
                <View style={styles.collapsedPreviewCard}>
                  <Text style={styles.collapsedPreviewCaption}>접힘 상태 미리보기</Text>
                  <View style={styles.collapsedColumns}>
                    {formatted.agents.slice(0, 2).map((agent, idx) => (
                      <React.Fragment key={`collapsed-${agent.id}`}>
                        {idx > 0 ? <View style={styles.collapsedDivider} /> : null}
                        <View style={styles.collapsedCol}>
                          <Text style={styles.collapsedAgentTitle} numberOfLines={1}>
                            {agent.shortName} · {agent.planTierLabel}
                          </Text>
                          <View style={styles.collapsedSubRow}>
                            {agent.hasFiveHourQuota && agent.fiveHourRemaining !== null ? (
                              <View style={styles.collapsedSubCol}>
                                <View style={styles.collapsedSubTop}>
                                  <Text style={styles.collapsedSubLabel}>
                                    {agent.hasWeeklyQuota ? '5h' : '5시간'}
                                  </Text>
                                  <Text style={[styles.collapsedSubPct, { color: agent.fiveHourAccentColor }]}>
                                    {agent.fiveHourRemaining}%
                                  </Text>
                                </View>
                                <View style={styles.collapsedBarTrack}>
                                  <View
                                    style={[
                                      styles.previewBarFill,
                                      {
                                        width: `${agent.fiveHourRemaining}%`,
                                        backgroundColor: agent.fiveHourAccentColor,
                                      },
                                    ]}
                                  />
                                </View>
                              </View>
                            ) : null}

                            {agent.hasWeeklyQuota && agent.weeklyRemaining !== null ? (
                              <View style={styles.collapsedSubCol}>
                                <View style={styles.collapsedSubTop}>
                                  <Text style={styles.collapsedSubLabel}>
                                    {agent.hasFiveHourQuota ? '주' : '주간 남음'}
                                  </Text>
                                  <Text style={[styles.collapsedSubPct, { color: agent.weeklyAccentColor }]}>
                                    {agent.weeklyRemaining}%
                                  </Text>
                                </View>
                                <View style={styles.collapsedBarTrack}>
                                  <View
                                    style={[
                                      styles.previewBarFill,
                                      {
                                        width: `${agent.weeklyRemaining}%`,
                                        backgroundColor: agent.weeklyAccentColor,
                                      },
                                    ]}
                                  />
                                </View>
                              </View>
                            ) : null}
                          </View>
                        </View>
                      </React.Fragment>
                    ))}
                  </View>
                </View>
              ) : null}

              {formatted.agents.map((agent) => (
                <View key={agent.id} style={styles.multiAgentSection}>
                  <View style={styles.barLabelRow}>
                    <Text style={styles.agentMiniTitle}>
                      {agent.name} · {agent.planTierLabel}
                    </Text>
                    <Text style={styles.barReset}>
                      {agent.creditsLabel ? `${agent.activeModel} · ${agent.creditsLabel}` : agent.activeModel}
                    </Text>
                  </View>

                  {agent.hasFiveHourQuota && agent.fiveHourRemaining !== null ? (
                    <View style={styles.barGroup}>
                      <View style={styles.barLabelRow}>
                        <Text style={styles.barName}>5시간 남은 잔량</Text>
                        <View style={styles.barRight}>
                          <Text style={[styles.barPct, { color: agent.fiveHourAccentColor }]}>
                            {agent.fiveHourRemaining}%
                          </Text>
                          <Text style={styles.barReset}>리셋 {agent.fiveHourResetText}</Text>
                        </View>
                      </View>
                      <View style={styles.previewBarTrack}>
                        <View
                          style={[
                            styles.previewBarFill,
                            {
                              width: `${agent.fiveHourRemaining}%`,
                              backgroundColor: agent.fiveHourAccentColor,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ) : null}

                  {agent.hasWeeklyQuota && agent.weeklyRemaining !== null ? (
                    <View style={styles.barGroup}>
                      <View style={styles.barLabelRow}>
                        <Text style={styles.barName}>일주일 남은 잔량</Text>
                        <View style={styles.barRight}>
                          <Text style={[styles.barPct, { color: agent.weeklyAccentColor }]}>
                            {agent.weeklyRemaining}%
                          </Text>
                          <Text style={styles.barReset}>리셋 {agent.weeklyResetText}</Text>
                        </View>
                      </View>
                      <View style={styles.previewBarTrack}>
                        <View
                          style={[
                            styles.previewBarFill,
                            {
                              width: `${agent.weeklyRemaining}%`,
                              backgroundColor: agent.weeklyAccentColor,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ) : null}
                </View>
              ))}

              <Text style={styles.previewFooter}>{formatted.body}</Text>
            </View>
          ) : (
            <View style={styles.dualBarsWrap}>
              <View style={styles.barGroup}>
                <View style={styles.barLabelRow}>
                  <Text style={styles.barName}>5시간 남은 잔량</Text>
                  <View style={styles.barRight}>
                    <Text style={[styles.barPct, { color: formatted.fiveHourAccentColor }]}>
                      {formatted.fiveHourRemaining}%
                    </Text>
                    <Text style={styles.barReset}>리셋 {formatted.fiveHourResetText}</Text>
                  </View>
                </View>
                <View style={styles.previewBarTrack}>
                  <View
                    style={[
                      styles.previewBarFill,
                      {
                        width: `${formatted.fiveHourRemaining}%`,
                        backgroundColor: formatted.fiveHourAccentColor,
                      },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.barGroup}>
                <View style={styles.barLabelRow}>
                  <Text style={styles.barName}>일주일 남은 잔량</Text>
                  <View style={styles.barRight}>
                    <Text style={[styles.barPct, { color: formatted.weeklyAccentColor }]}>
                      {formatted.weeklyRemaining}%
                    </Text>
                    <Text style={styles.barReset}>리셋 {formatted.weeklyResetText}</Text>
                  </View>
                </View>
                <View style={styles.previewBarTrack}>
                  <View
                    style={[
                      styles.previewBarFill,
                      {
                        width: `${formatted.weeklyRemaining}%`,
                        backgroundColor: formatted.weeklyAccentColor,
                      },
                    ]}
                  />
                </View>
              </View>

              <Text style={styles.previewFooter}>
                {formatted.activeModel} · {formatted.sourceLabel}
              </Text>
            </View>
          )
        ) : (
          <View style={styles.emptyPreview}>
            <Text style={styles.previewTitle}>Antigravity 데이터 대기 중...</Text>
            <Text style={styles.previewBody}>
              Mac 브릿지 또는 Google 계정에 연결하면 5시간·주간 막대 바가 상단 알림창에 표시됩니다.
            </Text>
          </View>
        )}

        <View style={styles.previewActions}>
          <Text style={styles.previewActionText}>새로고침</Text>
          <Text style={styles.previewActionText}>끄기</Text>
        </View>
      </View>

      {Platform.OS === 'android' && nativeNotificationAvailable && !notificationPermissionGranted ? (
        <View style={styles.permissionBox}>
          <Text style={styles.permissionText}>
            Android 알림 권한이 꺼져 있어 상단 알림바가 표시되지 않습니다. 아래 버튼을 눌러 알림 권한을 허용해 주세요.
          </Text>
          <Pressable
            style={({ pressed }) => [styles.permissionBtn, pressed && styles.refreshBtnPressed]}
            onPress={onRequestNotificationPermission}
          >
            <Text style={styles.permissionBtnText}>알림 권한 허용하기</Text>
          </Pressable>
        </View>
      ) : null}

      {!nativeNotificationAvailable ? (
        <Text style={styles.hintText}>
          현재 Expo Go/웹 환경에서는 상단 고정 네이티브 알림이 비활성화됩니다. APK/AAB로 설치하면 상단 알림바가 실제로 고정됩니다.
        </Text>
      ) : null}

      {Platform.OS === 'ios' && !iosLiveActivityAvailable ? (
        <Text style={styles.hintText}>
          iOS Dynamic Island/Live Activity는 Xcode Widget Extension 타깃 연결 후 활성화됩니다.
        </Text>
      ) : null}

      <Pressable
        style={({ pressed }) => [styles.refreshBtn, pressed && styles.refreshBtnPressed]}
        onPress={onRefreshNow}
        disabled={loading}
      >
        <Text style={styles.refreshBtnText}>{loading ? '갱신 중...' : '지금 사용량 새로고침'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    color: '#F1F5F9',
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: '#8B98B0',
    fontSize: 12,
    marginTop: 2,
  },
  previewBox: {
    backgroundColor: '#0A0F18',
    borderColor: '#29354B',
    borderWidth: 1,
    borderRadius: 13,
    padding: 13,
    gap: 9,
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewApp: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  previewTag: {
    color: '#60A5FA',
    fontSize: 11,
    fontWeight: '700',
  },
  dualBarsWrap: {
    gap: 9,
  },
  collapsedPreviewCard: {
    backgroundColor: '#111827',
    borderColor: '#253147',
    borderWidth: 1,
    borderRadius: 10,
    padding: 9,
    gap: 6,
  },
  collapsedPreviewCaption: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
  },
  collapsedColumns: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  collapsedDivider: {
    width: 1,
    backgroundColor: '#253147',
  },
  collapsedCol: {
    flex: 1,
    gap: 4,
  },
  collapsedAgentTitle: {
    color: '#F1F5F9',
    fontSize: 11,
    fontWeight: '800',
  },
  collapsedSubRow: {
    flexDirection: 'row',
    gap: 6,
  },
  collapsedSubCol: {
    flex: 1,
    gap: 3,
  },
  collapsedSubTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  collapsedSubLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
  },
  collapsedSubPct: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  collapsedBarTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  multiAgentSection: {
    gap: 6,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1E293B',
  },
  agentMiniTitle: {
    color: '#93C5FD',
    fontSize: 11.5,
    fontWeight: '800',
  },
  barGroup: {
    gap: 4,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  barName: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  barRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  barPct: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  barReset: {
    color: '#94A3B8',
    fontSize: 11,
  },
  previewBarTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  previewBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  previewFooter: {
    color: '#94A3B8',
    fontSize: 11,
  },
  emptyPreview: {
    gap: 4,
  },
  previewTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '700',
  },
  previewBody: {
    color: '#CBD5E1',
    fontSize: 12,
  },
  previewActions: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 2,
  },
  previewActionText: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '700',
  },
  hintText: {
    color: '#FBBF24',
    fontSize: 12,
    lineHeight: 17,
  },
  permissionBox: {
    backgroundColor: '#2A1F0B',
    borderColor: '#92400E',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  permissionText: {
    color: '#FDE68A',
    fontSize: 12,
    lineHeight: 17,
  },
  permissionBtn: {
    backgroundColor: '#D97706',
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  permissionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  refreshBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  refreshBtnPressed: {
    opacity: 0.85,
  },
  refreshBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
