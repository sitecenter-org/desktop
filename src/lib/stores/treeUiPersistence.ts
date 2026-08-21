import { writable } from 'svelte/store';

export type AccountTreeUi = {
	expansion?: Record<string, boolean>;
	treeScrollTop?: number;
	searchQuery?: string;
};

type TreeUiBlob = {
	byAccount: Record<string, AccountTreeUi>;
};

const DEBOUNCE_MS = 300;

let treeStore: Awaited<ReturnType<typeof import('@tauri-apps/plugin-store').load>> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPatch: { accountKey: string; patch: Partial<AccountTreeUi> } | null = null;

/** Set from `refreshData` so TreeMenu can restore scroll after layout. */
export const pendingScrollTop = writable<number | null>(null);

export function sanitizeAccountKey(code: string): string {
	const t = code.trim();
	if (!t) return '_empty';
	return t.replace(/[^a-zA-Z0-9_-]/g, '_');
}

async function getTreeUiStore() {
	if (!treeStore) {
		const { load } = await import('@tauri-apps/plugin-store');
		treeStore = await load('tree-ui.json', {
			defaults: {},
			autoSave: true
		});
	}
	return treeStore;
}

export async function loadAccountTreeUi(accountCode: string): Promise<AccountTreeUi | undefined> {
	const key = sanitizeAccountKey(accountCode);
	try {
		const store = await getTreeUiStore();
		const blob = (await store.get<TreeUiBlob>('treeUi')) ?? { byAccount: {} };
		return blob.byAccount?.[key];
	} catch (e) {
		console.error('Failed to load tree UI state:', e);
		return undefined;
	}
}

async function flushPatch(entry: { accountKey: string; patch: Partial<AccountTreeUi> }) {
	try {
		const store = await getTreeUiStore();
		const blob = (await store.get<TreeUiBlob>('treeUi')) ?? { byAccount: {} };
		if (!blob.byAccount) blob.byAccount = {};
		const prev = blob.byAccount[entry.accountKey] ?? {};
		blob.byAccount[entry.accountKey] = { ...prev, ...entry.patch };
		await store.set('treeUi', blob);
	} catch (e) {
		console.error('Failed to save tree UI state:', e);
	}
}

async function flushPending() {
	if (!pendingPatch) return;
	const entry = pendingPatch;
	pendingPatch = null;
	await flushPatch(entry);
}

/** Debounced merge into `treeUi.byAccount[sanitize(accountCode)]`. */
export function scheduleTreeUiSave(accountCode: string, patch: Partial<AccountTreeUi>): void {
	if (!accountCode.trim()) return;
	const accountKey = sanitizeAccountKey(accountCode);
	if (pendingPatch && pendingPatch.accountKey !== accountKey) {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = null;
		const prev = pendingPatch;
		pendingPatch = null;
		void flushPatch(prev);
	}
	if (!pendingPatch) {
		pendingPatch = { accountKey, patch: { ...patch } };
	} else {
		pendingPatch.patch = { ...pendingPatch.patch, ...patch };
	}
	if (saveTimer) clearTimeout(saveTimer);
	saveTimer = setTimeout(() => {
		saveTimer = null;
		void flushPending();
	}, DEBOUNCE_MS);
}

export async function clearTreeUiForAccount(accountCode: string): Promise<void> {
	if (!accountCode.trim()) return;
	const key = sanitizeAccountKey(accountCode);
	try {
		const store = await getTreeUiStore();
		const blob = (await store.get<TreeUiBlob>('treeUi')) ?? { byAccount: {} };
		if (!blob.byAccount) blob.byAccount = {};
		delete blob.byAccount[key];
		await store.set('treeUi', blob);
	} catch (e) {
		console.error('Failed to clear tree UI state:', e);
	}
}
