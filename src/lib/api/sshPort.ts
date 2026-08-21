/** Coerce API values (number or string) for Tauri `Option<u16>` and `ssh -p`. */
export function normalizeSshPort(v: unknown): number | undefined {
	if (v == null || v === '') return undefined;
	const n =
		typeof v === 'number' && Number.isFinite(v) ? v : parseInt(String(v).trim(), 10);
	if (!Number.isFinite(n) || n < 1 || n > 65535) return undefined;
	return n;
}

/** For `invoke('open_ssh', { port })` — must be number or null, never a string. */
export function sshPortForInvoke(v: unknown): number | null {
	const n = normalizeSshPort(v);
	return n === undefined ? null : n;
}
