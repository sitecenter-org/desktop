const STORAGE_KEY = 'sitecenter_desktop_oauth';

export interface PendingOauthSession {
	state: string;
	codeVerifier: string;
	redirectUri: string;
	apiBaseUrl: string;
}

export function savePendingOauth(session: PendingOauthSession): void {
	sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function loadPendingOauth(): PendingOauthSession | null {
	const raw = sessionStorage.getItem(STORAGE_KEY);
	if (!raw) return null;
	try {
		return JSON.parse(raw) as PendingOauthSession;
	} catch {
		return null;
	}
}

export function clearPendingOauth(): void {
	sessionStorage.removeItem(STORAGE_KEY);
}
