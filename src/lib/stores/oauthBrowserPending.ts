import { writable } from 'svelte/store';

/** True while waiting for the user to finish Keycloak sign-in in the system browser. */
export const oauthBrowserPending = writable(false);
