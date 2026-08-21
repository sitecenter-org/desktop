import type { AccountSummary } from '$lib/api/types';

export async function fetchGlobalAccounts(
	apiBaseUrl: string,
	accessToken: string
): Promise<AccountSummary[]> {
	const base = apiBaseUrl.replace(/\/$/, '');
	const res = await fetch(`${base}/api/v1/global/accounts`, {
		headers: { Authorization: `Bearer ${accessToken}` }
	});
	if (!res.ok) {
		throw new Error(`Failed to list accounts (${res.status})`);
	}
	return res.json() as Promise<AccountSummary[]>;
}
