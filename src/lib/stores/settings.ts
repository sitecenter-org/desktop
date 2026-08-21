import { writable, get } from 'svelte/store';
import type { AppSettings, AuthMode, WindowsSshClient } from '$lib/api/types';
import { clearTreeUiForAccount } from './treeUiPersistence';

const DEFAULT_SETTINGS: AppSettings = {
	apiBaseUrl: '',
	accountCode: '',
	authMode: 'keycloak',
	apiToken: '',
	windowsSshClient: 'ssh'
};

export const settings = writable<AppSettings>(DEFAULT_SETTINGS);
export const isConfigured = writable(false);

/** Allowed workspace list auto-refresh intervals (ms). Persisted under its own store key so partial `saveSettings` calls do not wipe it. */
export const WORKSPACE_LIST_AUTO_REFRESH_ALLOWED_MS = [5000, 15000, 30000, 60000, 300000] as const;
export const DEFAULT_WORKSPACE_LIST_AUTO_REFRESH_MS = 60_000;
export const workspaceListAutoRefreshMs = writable<number>(DEFAULT_WORKSPACE_LIST_AUTO_REFRESH_MS);

let storePlugin: Awaited<ReturnType<typeof import('@tauri-apps/plugin-store').load>> | null = null;

const WORKSPACE_LIST_AUTO_REFRESH_KEY = 'workspaceListAutoRefreshMs';

function normalizeWorkspaceListAutoRefreshMs(raw: unknown): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_WORKSPACE_LIST_AUTO_REFRESH_MS;
	return (WORKSPACE_LIST_AUTO_REFRESH_ALLOWED_MS as readonly number[]).includes(raw)
		? raw
		: DEFAULT_WORKSPACE_LIST_AUTO_REFRESH_MS;
}

function isSettingsComplete(s: AppSettings): boolean {
	if (!s.apiBaseUrl?.trim() || !s.accountCode?.trim()) return false;
	if (s.authMode === 'api_token') {
		return !!s.apiToken?.trim();
	}
	return !!(s.keycloakRefreshToken?.trim() && s.keycloakAccessToken?.trim());
}

function normalizeWindowsSshClient(raw: unknown): WindowsSshClient {
	return raw === 'putty_pageant' ? 'putty_pageant' : 'ssh';
}

/** Migrate legacy settings (API token only, no authMode). */
function normalizeSettings(raw: unknown): AppSettings | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const apiBaseUrl = typeof r.apiBaseUrl === 'string' ? r.apiBaseUrl : '';
	const accountCode = typeof r.accountCode === 'string' ? r.accountCode : '';
	const apiToken = typeof r.apiToken === 'string' ? r.apiToken : '';

	let authMode: AuthMode | null =
		r.authMode === 'keycloak' || r.authMode === 'api_token' ? (r.authMode as AuthMode) : null;
	if (!authMode) {
		authMode = apiToken.trim() ? 'api_token' : 'keycloak';
	}

	const out: AppSettings = {
		apiBaseUrl,
		accountCode,
		authMode,
		apiToken,
		windowsSshClient: normalizeWindowsSshClient(r.windowsSshClient),
		keycloakRefreshToken: typeof r.keycloakRefreshToken === 'string' ? r.keycloakRefreshToken : undefined,
		keycloakAccessToken: typeof r.keycloakAccessToken === 'string' ? r.keycloakAccessToken : undefined,
		keycloakAccessExpiresAt:
			typeof r.keycloakAccessExpiresAt === 'number' ? r.keycloakAccessExpiresAt : undefined
	};

	return out;
}

async function getStore() {
	if (!storePlugin) {
		const { load } = await import('@tauri-apps/plugin-store');
		storePlugin = await load('settings.json', {
			defaults: {},
			autoSave: true
		});
	}
	return storePlugin;
}

export async function loadSettings(): Promise<void> {
	try {
		const store = await getStore();
		const saved = await store.get<unknown>('appSettings');
		const normalized = normalizeSettings(saved);
		if (normalized && isSettingsComplete(normalized)) {
			settings.set(normalized);
			isConfigured.set(true);
		} else {
			isConfigured.set(false);
		}
	} catch (e) {
		console.error('Failed to load settings:', e);
	}
	try {
		const store = await getStore();
		const raw = await store.get<unknown>(WORKSPACE_LIST_AUTO_REFRESH_KEY);
		workspaceListAutoRefreshMs.set(normalizeWorkspaceListAutoRefreshMs(raw));
	} catch (e) {
		console.error('Failed to load workspace list auto-refresh preference:', e);
	}
}

export async function saveWorkspaceListAutoRefreshMs(ms: number): Promise<void> {
	const next = normalizeWorkspaceListAutoRefreshMs(ms);
	try {
		const store = await getStore();
		await store.set(WORKSPACE_LIST_AUTO_REFRESH_KEY, next);
		workspaceListAutoRefreshMs.set(next);
	} catch (e) {
		console.error('Failed to save workspace list auto-refresh preference:', e);
	}
}

export async function saveSettings(newSettings: AppSettings): Promise<void> {
	try {
		const store = await getStore();
		await store.set('appSettings', newSettings);
		settings.set(newSettings);
		isConfigured.set(isSettingsComplete(newSettings));
	} catch (e) {
		console.error('Failed to save settings:', e);
	}
}

/** Clear Keycloak tokens but keep API URL and account code so the user can sign in again quickly. */
export async function clearKeycloakSession(): Promise<void> {
	const s = get(settings);
	await saveSettings({
		...s,
		authMode: 'keycloak',
		apiToken: '',
		keycloakAccessToken: undefined,
		keycloakRefreshToken: undefined,
		keycloakAccessExpiresAt: undefined
	});
}

export async function clearSettings(): Promise<void> {
	const accountCode = get(settings).accountCode;
	try {
		const store = await getStore();
		await store.delete('appSettings');
		await clearTreeUiForAccount(accountCode);
		settings.set(DEFAULT_SETTINGS);
		isConfigured.set(false);
	} catch (e) {
		console.error('Failed to clear settings:', e);
	}
}

export function getSettings(): AppSettings {
	return get(settings);
}
