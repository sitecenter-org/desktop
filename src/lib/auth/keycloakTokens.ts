import { KEYCLOAK_CLIENT_ID, keycloakAuthorizeUrl, keycloakTokenUrl } from '$lib/config/keycloak';

/** Keycloak rejected the refresh token (expired, revoked, or session ended). User must sign in again. */
export class RefreshTokenInvalidError extends Error {
	override readonly name = 'RefreshTokenInvalidError';
	constructor() {
		super('Refresh token is no longer valid');
	}
}

export interface KeycloakTokenResponse {
	access_token: string;
	refresh_token?: string;
	expires_in: number;
	token_type?: string;
}

export function buildAuthorizeUrl(params: {
	redirectUri: string;
	state: string;
	codeChallenge: string;
}): string {
	const u = new URL(keycloakAuthorizeUrl());
	u.searchParams.set('client_id', KEYCLOAK_CLIENT_ID);
	u.searchParams.set('redirect_uri', params.redirectUri);
	u.searchParams.set('response_type', 'code');
	u.searchParams.set('scope', 'openid profile email offline_access');
	u.searchParams.set('state', params.state);
	u.searchParams.set('code_challenge', params.codeChallenge);
	u.searchParams.set('code_challenge_method', 'S256');
	return u.toString();
}

export async function exchangeAuthorizationCode(params: {
	redirectUri: string;
	code: string;
	codeVerifier: string;
}): Promise<KeycloakTokenResponse> {
	const body = new URLSearchParams({
		grant_type: 'authorization_code',
		client_id: KEYCLOAK_CLIENT_ID,
		code: params.code,
		redirect_uri: params.redirectUri,
		code_verifier: params.codeVerifier
	});

	const res = await fetch(keycloakTokenUrl(), {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body
	});

	if (!res.ok) {
		const text = await res.text();
		throw new Error(`Token exchange failed (${res.status}): ${text.slice(0, 200)}`);
	}

	return res.json() as Promise<KeycloakTokenResponse>;
}

export async function refreshAccessToken(refreshToken: string): Promise<KeycloakTokenResponse> {
	const body = new URLSearchParams({
		grant_type: 'refresh_token',
		client_id: KEYCLOAK_CLIENT_ID,
		refresh_token: refreshToken
	});

	const res = await fetch(keycloakTokenUrl(), {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body
	});

	if (!res.ok) {
		const text = await res.text();
		if (res.status === 400 && isInvalidGrantBody(text)) {
			throw new RefreshTokenInvalidError();
		}
		throw new Error(`Token refresh failed (${res.status}): ${text.slice(0, 200)}`);
	}

	return res.json() as Promise<KeycloakTokenResponse>;
}

function isInvalidGrantBody(text: string): boolean {
	try {
		const j = JSON.parse(text) as { error?: string };
		return j.error === 'invalid_grant';
	} catch {
		return text.includes('invalid_grant');
	}
}
