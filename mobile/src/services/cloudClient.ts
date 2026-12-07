import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { FIREBASE_CONFIG, isMobileFirebaseConfigured } from '../config/firebase';
import type { CloudAccountSession, PlanTier, UsageSnapshot } from '../types/usage';
import { saveCloudSession } from './storage';

let googleConfigured = false;

export function configureGoogleSignIn(): void {
  if (googleConfigured || !isMobileFirebaseConfigured()) {
    return;
  }
  GoogleSignin.configure({
    webClientId: FIREBASE_CONFIG.webClientId,
  });
  googleConfigured = true;
}

export async function signInWithGoogle(): Promise<CloudAccountSession> {
  if (!isMobileFirebaseConfigured()) {
    throw new Error(
      'Firebase 설정이 비어 있습니다. mobile/.env.example을 mobile/.env.local로 복사해 본인 Firebase 프로젝트 키를 입력한 뒤 다시 빌드해 주세요.'
    );
  }
  configureGoogleSignIn();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if ('type' in response && response.type === 'cancelled') {
      throw new Error('Google 로그인이 취소되었습니다.');
    }

    const dataObj = 'data' in response ? response.data : (response as unknown as { idToken?: string; user?: Record<string, unknown> });
    const googleIdToken = dataObj?.idToken;
    if (!googleIdToken) {
      throw new Error('Google ID 토큰을 가져오지 못했습니다. Firebase SHA-1 설정을 확인해 주세요.');
    }

    const exchangeUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`;
    const res = await fetch(exchangeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        postBody: `id_token=${encodeURIComponent(googleIdToken)}&providerId=google.com`,
        requestUri: 'http://localhost',
        returnIdpCredential: true,
        returnSecureToken: true,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.idToken || !json.refreshToken || !json.localId) {
      const errMsg = json?.error?.message || `Firebase 로그인 교환 실패 (${res.status})`;
      throw new Error(errMsg);
    }

    const expiresInSec = Number(json.expiresIn || 3600);
    const userInfo = (dataObj as { user?: { email?: string; name?: string; photo?: string } } | null)?.user;
    const session: CloudAccountSession = {
      uid: String(json.localId),
      email: json.email || userInfo?.email || null,
      displayName: json.displayName || userInfo?.name || null,
      photoUrl: json.photoUrl || userInfo?.photo || null,
      idToken: String(json.idToken),
      refreshToken: String(json.refreshToken),
      expiresAt: Date.now() + expiresInSec * 1000,
    };
    await saveCloudSession(session);
    return session;
  } catch (err: unknown) {
    const code = (err as { code?: string | number })?.code;
    if (code === statusCodes.SIGN_IN_CANCELLED) {
      throw new Error('Google 로그인이 취소되었습니다.');
    }
    if (code === statusCodes.IN_PROGRESS) {
      throw new Error('Google 로그인이 이미 진행 중입니다.');
    }
    if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error('Google Play 서비스를 사용할 수 없습니다.');
    }
    if (err instanceof Error) {
      if (code !== undefined && !err.message.includes(String(code))) {
        throw new Error(`${err.message} (code: ${String(code)})`);
      }
      throw err;
    }
    throw new Error(
      code !== undefined
        ? `Google 로그인 중 알 수 없는 오류가 발생했습니다. (code: ${String(code)})`
        : 'Google 로그인 중 알 수 없는 오류가 발생했습니다.'
    );
  }
}

export async function ensureValidFirebaseSession(session: CloudAccountSession, forceRefresh = false): Promise<CloudAccountSession> {
  if (!forceRefresh && session.idToken && session.expiresAt - 120_000 > Date.now()) {
    return session;
  }
  const url = `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`;
  const body = `grant_type=refresh_token&refresh_token=${encodeURIComponent(session.refreshToken)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const json = await res.json();
  if (!res.ok || !json.id_token) {
    throw new Error(json?.error?.message || '세션이 만료되었습니다. Google 계정으로 다시 로그인해 주세요.');
  }
  const expiresInSec = Number(json.expires_in || 3600);
  const nextSession: CloudAccountSession = {
    ...session,
    uid: json.user_id ? String(json.user_id) : session.uid,
    refreshToken: json.refresh_token ? String(json.refresh_token) : session.refreshToken,
    idToken: String(json.id_token),
    expiresAt: Date.now() + expiresInSec * 1000,
  };
  await saveCloudSession(nextSession);
  return nextSession;
}

async function firestoreFetch(
  session: CloudAccountSession,
  docPath: string,
  init: RequestInit = {},
  retried = false
): Promise<{ res: Response; session: CloudAccountSession }> {
  const valid = await ensureValidFirebaseSession(session, retried);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CONFIG.projectId)}/databases/(default)/documents/${docPath}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
      Authorization: `Bearer ${valid.idToken}`,
    },
  });
  if (res.status === 401 && !retried) {
    return firestoreFetch(valid, docPath, init, true);
  }
  return { res, session: valid };
}

export async function fetchCloudUsage(session: CloudAccountSession): Promise<{
  snapshot: UsageSnapshot;
  updatedAt: string | null;
  hostName: string | null;
  session: CloudAccountSession;
}> {
  const { res, session: nextSession } = await firestoreFetch(
    session,
    `users/${encodeURIComponent(session.uid)}/usage/latest`,
    { method: 'GET' }
  );

  if (res.status === 404) {
    throw new Error(
      'Mac에서 http://localhost:47821/cloud-login 으로 동일한 Google 계정을 1회 연결해 주세요.'
    );
  }
  if (!res.ok) {
    throw new Error(`클라우드 사용량 조회 실패 (${res.status})`);
  }

  const doc = await res.json();
  const fields = doc?.fields;
  const rawJson = fields?.snapshotJson?.stringValue;
  if (!rawJson) {
    throw new Error('클라우드 사용량 데이터가 비어 있습니다. Mac 브릿지 동기화를 확인해 주세요.');
  }

  const snapshot = JSON.parse(rawJson) as UsageSnapshot;
  const updatedAt = fields?.updatedAt?.stringValue || null;
  const hostName = fields?.hostName?.stringValue || null;
  return { snapshot, updatedAt, hostName, session: nextSession };
}

export async function pushCloudCalibration(
  session: CloudAccountSession,
  planTier: PlanTier,
  remainingPercent: number | null
): Promise<CloudAccountSession> {
  const fields: Record<string, unknown> = {
    planTier: { stringValue: planTier },
    requestedAt: { stringValue: new Date().toISOString() },
    remainingPercent:
      remainingPercent === null
        ? { nullValue: null }
        : { integerValue: String(Math.round(remainingPercent)) },
  };
  const { res, session: nextSession } = await firestoreFetch(
    session,
    `users/${encodeURIComponent(session.uid)}/calibration/pending`,
    {
      method: 'PATCH',
      body: JSON.stringify({ fields }),
    }
  );
  if (!res.ok) {
    throw new Error(`클라우드 보정 전송 실패 (${res.status})`);
  }
  return nextSession;
}

export async function signOutGoogleAccount(): Promise<void> {
  try {
    configureGoogleSignIn();
    await GoogleSignin.signOut();
  } catch {
    // ignore if already signed out
  }
}
