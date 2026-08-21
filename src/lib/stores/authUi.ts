import { writable } from 'svelte/store';

/** Shown on login screen after failed OAuth resume, etc. */
export const authBannerError = writable<string | null>(null);
