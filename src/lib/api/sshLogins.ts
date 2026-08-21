/** Parse a semicolon-separated SSH user field into one or more usable logins. */
export function parseSshLogins(value: unknown): string[] {
	const seen = new Set<string>();
	const logins = String(value ?? '')
		.split(';')
		.map((login) => login.trim())
		.filter((login) => login.length > 0)
		.filter((login) => {
			if (seen.has(login)) return false;
			seen.add(login);
			return true;
		});

	return logins.length > 0 ? logins : ['root'];
}
