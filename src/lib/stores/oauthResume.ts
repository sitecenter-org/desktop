import { writable } from 'svelte/store';
import type { AccountSummary } from '$lib/api/types';

/** After Keycloak login, user must pick an account when they belong to more than one. */
export type OauthResumeState =
	| null
	| {
			apiBaseUrl: string;
			accounts: AccountSummary[];
			accessToken: string;
			refreshToken: string;
			expiresIn: number;
	  };

export const oauthResume = writable<OauthResumeState>(null);
