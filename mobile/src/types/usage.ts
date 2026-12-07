export type PlanTier = 'free' | 'pro' | 'ultra';
export type PlanTierDetectedBy = 'official' | 'auth' | 'config';
export type UsageSource = 'cli_quota' | 'session_rate_limit' | 'calibrated' | 'transcript_estimate';
export type StatusLevel = 'ok' | 'warning' | 'critical';
export type ConnectionMode = 'cloud' | 'local';

export interface CloudAccountSession {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoUrl: string | null;
  idToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface ModelUsageEntry {
  model: string;
  invocations: number;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  netTokens: number;
  weightedTokens: number;
  totalTokens: number;
}

export interface WindowUsage {
  invocations: number;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  netTokens: number;
  weightedTokens: number;
  totalTokens: number;
  earliestEventAt: string | null;
  latestEventAt: string | null;
  byModel: ModelUsageEntry[];
  budgetTokens?: number;
  usedPercent?: number | null;
  remainingPercent?: number | null;
  resetAt?: string | null;
  resetInSeconds?: number | null;
  resetText?: string;
  bucketId?: string | null;
}

export interface AgentCreditsInfo {
  hasCredits: boolean;
  unlimited: boolean;
  balance: number | null;
}

export interface QuotaBucketSummary {
  bucketId: string;
  remainingPercent: number;
  usedPercent: number;
  resetTime: string | null;
  resetInSeconds: number | null;
}

export interface AgentUsageSnapshot {
  id: string;
  name: string;
  shortName: string;
  accentColor?: string;
  detected: boolean;
  source: UsageSource;
  sourceLabel: string;
  planTier: string;
  planTierLabel: string;
  planTierDetectedBy: PlanTierDetectedBy;
  hasFiveHourQuota: boolean;
  hasWeeklyQuota: boolean;
  remainingPercent: number;
  usedPercent: number;
  primaryBucketId: string | null;
  resetAt: string | null;
  resetInSeconds: number | null;
  resetText: string;
  statusLevel: StatusLevel;
  activeModel: string;
  credits?: AgentCreditsInfo | null;
  lastActivityAt?: string | null;
  buckets: QuotaBucketSummary[];
  fiveHour: WindowUsage;
  weekly: WindowUsage;
  today: WindowUsage;
}

export interface NotificationPayload {
  title: string;
  shortLabel: string;
  body: string;
  progressMax: number;
  progressCurrent: number;
  statusLevel: StatusLevel;
}

export interface UsageSnapshot {
  generatedAt: string;
  source: UsageSource;
  sourceLabel: string;
  planTier: string;
  planTierLabel?: string;
  planTierDetectedBy?: PlanTierDetectedBy;
  usedPercent: number;
  remainingPercent: number;
  primaryBucketId: string | null;
  resetAt: string | null;
  resetInSeconds: number | null;
  resetText: string;
  statusLevel: StatusLevel;
  activeModel: string;
  weekly: WindowUsage & {
    usedPercent: number;
    remainingPercent: number;
    budgetTokens: number;
  };
  fiveHour: WindowUsage & {
    budgetTokens: number;
  };
  today: WindowUsage;
  agentCount?: number;
  agents?: AgentUsageSnapshot[];
  cliQuota: {
    receivedAt: string;
    planTier: string | null;
    email: string | null;
    model: string | null;
    buckets: QuotaBucketSummary[];
  } | null;
  lastHookEvent: {
    eventName: string;
    modelName: string | null;
    conversationId: string | null;
    receivedAt: string;
  } | null;
  scanMeta: {
    transcriptFilesCount: number;
    totalRecordsScanned: number;
    codexSessionFilesCount?: number;
  };
  notification: NotificationPayload;
}

export interface BridgeConfig {
  port: number;
  requireAuth: boolean;
  planTier: PlanTier;
  fiveHourTokenBudget: number;
  weeklyTokenBudget: number;
  calibration: {
    remainingPercent: number | null;
    calibratedAt: string | null;
    resetAt: string | null;
  };
  alertThresholds: number[];
}

export interface MobileSettings {
  connectionMode: ConnectionMode;
  bridgeUrl: string;
  authToken: string;
  ongoingBarEnabled: boolean;
  liveActivityEnabled: boolean;
  pollingIntervalSec: number;
  lowQuotaAlertsEnabled: boolean;
  alertThresholds: number[];
}
