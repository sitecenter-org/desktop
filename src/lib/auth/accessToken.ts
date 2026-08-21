import { get } from 'svelte/store';
import type { AppSettings } from '$lib/api/types';
import { settings, saveSettings, clearKeycloakSession } from '$lib/stores/settings';
import { refreshAccessToken, RefreshTokenInvalidError } from '$lib/auth/keycloakTokens';
import { authBannerError } from '$lib/stores/authUi';

const REFRESH_SKEW_MS = 60_000;

let refreshInFlight: Promise<string> | null = null;

function accessExpiresAt(s: AppSettings): number | undefined {
	return s.keycloakAccessExpiresAt;
}

function applyTokenResponse(base: AppSettings, tr: { access_token: string; refresh_token?: string; expires_in: number }): AppSettings {
	const now = Date.now();
	const next: AppSettings = {
		...base,
		authMode: 'keycloak',
		keycloakAccessToken: tr.access_token,
		keycloakAccessExpiresAt: now + tr.expires_in * 1000
	};
	if (tr.refresh_token) {
		next.keycloakRefreshToken = tr.refresh_token;
	}
	return next;
}

async function doRefresh(base: AppSettings): Promise<string> {
	const rt = base.keycloakRefreshToken;
	if (!rt) {
		throw new Error('No refresh token; sign in again.');
	}
	let tr: Awaited<ReturnType<typeof refreshAccessToken>>;
	try {
		tr = await refreshAccessToken(rt);
	} catch (e) {
		if (e instanceof RefreshTokenInvalidError) {
			await clearKeycloakSession();
			authBannerError.set('Your session expired. Please sign in again.');
			throw new Error('Session expired. Please sign in again.');
		}
		throw e;
	}
	const merged = applyTokenResponse(base, tr);
	await saveSettings(merged);
	return tr.access_token;
}

/** Returns a usable access token for SiteCenter API calls (Keycloak JWT or integration API token). */
export async function getValidAccessToken(): Promise<string> {
	const s = get(settings);

	if (s.authMode === 'api_token') {
		if (!s.apiToken?.trim()) throw new Error('API token missing');
		return s.apiToken.trim();
	}

	if (!s.keycloakAccessToken?.trim()) {
		throw new Error('Not signed in');
	}

	const exp = accessExpiresAt(s);
	const now = Date.now();
	if (exp && now < exp - REFRESH_SKEW_MS) {
		return s.keycloakAccessToken.trim();
	}

	if (refreshInFlight) {
		return refreshInFlight;
	}

	refreshInFlight = (async () => {
		try {
			return await doRefresh(s);
		} finally {
			refreshInFlight = null;
		}
	})();

	return refreshInFlight;
}
