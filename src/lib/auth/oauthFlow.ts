import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { loadPendingOauth, clearPendingOauth } from '$lib/auth/oauthSession';
import { exchangeAuthorizationCode } from '$lib/auth/keycloakTokens';
import { fetchGlobalAccounts } from '$lib/auth/accountsApi';
import { getSettings, saveSettings } from '$lib/stores/settings';
import { oauthResume } from '$lib/stores/oauthResume';
import type { AppSettings } from '$lib/api/types';

export interface OauthCallbackPayload {
	code?: string;
	error?: string;
	errorDescription?: string; // serde camelCase from Rust
}

/** Whether the loopback callback was consumed (success, error, or account picker). */
export type OAuthFlowResult = 'skipped' | 'handled';

/**
 * After the browser hits the loopback callback, finish PKCE and persist session or show account picker.
 */
export async function tryCompleteOAuthLogin(): Promise<OAuthFlowResult> {
	const pending = loadPendingOauth();
	if (!pending) return 'skipped';

	let payload: OauthCallbackPayload | null = null;
	try {
		payload = (await invoke('oauth_take_callback_result')) as OauthCallbackPayload | null;
	} catch {
		return 'skipped';
	}

	if (!payload?.code && !payload?.error) {
		return 'skipped';
	}

	clearPendingOauth();

	if (payload.error) {
		const msg = payload.errorDescription || payload.error;
		oauthResume.set(null);
		throw new Error(msg);
	}

	if (!payload.code) {
		throw new Error('No authorization code received');
	}

	const tr = await exchangeAuthorizationCode({
		redirectUri: pending.redirectUri,
		code: payload.code,
		codeVerifier: pending.codeVerifier
	});

	const access = tr.access_token;
	const refresh = tr.refresh_token;
	if (!refresh) {
		throw new Error('Keycloak did not return a refresh token');
	}

	const accounts = await fetchGlobalAccounts(pending.apiBaseUrl, access);

	if (accounts.length === 0) {
		throw new Error('No SiteCenter accounts found for this user');
	}

	const now = Date.now();
	const baseSettings: AppSettings = {
		apiBaseUrl: pending.apiBaseUrl.trim(),
		accountCode: '',
		authMode: 'keycloak',
		apiToken: '',
		windowsSshClient: getSettings().windowsSshClient,
		keycloakAccessToken: access,
		keycloakRefreshToken: refresh,
		keycloakAccessExpiresAt: now + tr.expires_in * 1000
	};

	if (accounts.length === 1) {
		const code = accounts[0].code;
		if (!code) {
			throw new Error('Account has no code');
		}
		await saveSettings({ ...baseSettings, accountCode: code });
		oauthResume.set(null);
		return 'handled';
	}

	oauthResume.set({
		apiBaseUrl: pending.apiBaseUrl.trim(),
		accounts,
		accessToken: access,
		refreshToken: refresh,
		expiresIn: tr.expires_in
	});
	return 'handled';
}

const OAUTH_CALLBACK_EVENT = 'oauth-callback-received';

/**
 * Listen for Rust to signal that the loopback OAuth callback was received (external browser flow).
 */
export async function subscribeOAuthCallbackReceived(
	handler: () => void | Promise<void>
): Promise<UnlistenFn> {
	return listen(OAUTH_CALLBACK_EVENT, () => {
		void handler();
	});
}
