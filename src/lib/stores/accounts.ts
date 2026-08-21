import { writable, get } from 'svelte/store';
import type { AccountSummary } from '$lib/api/types';
import { fetchGlobalAccounts } from '$lib/auth/accountsApi';
import { getValidAccessToken } from '$lib/auth/accessToken';
import { settings, saveSettings } from './settings';
import { refreshData } from './connections';

export const accounts = writable<AccountSummary[]>([]);

export async function loadAccounts(): Promise<void> {
	const s = get(settings);
	if (s.authMode !== 'keycloak' || !s.apiBaseUrl?.trim()) {
		accounts.set([]);
		return;
	}

	try {
		const token = await getValidAccessToken();
		const list = await fetchGlobalAccounts(s.apiBaseUrl, token);
		accounts.set(list);
	} catch (e) {
		console.error('Failed to load accounts:', e);
		accounts.set([]);
	}
}

export async function switchAccount(code: string): Promise<void> {
	const trimmed = code.trim();
	if (!trimmed) return;

	const s = get(settings);
	if (trimmed === s.accountCode) return;

	await saveSettings({ ...s, accountCode: trimmed });
	await refreshData();
}
