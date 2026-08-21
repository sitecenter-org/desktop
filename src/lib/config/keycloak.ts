/** Keycloak OIDC (must match realm client `sitecenter-desktop` — see sitecenter-desktop/CLAUDE.md). */
export const KEYCLOAK_BASE = import.meta.env.VITE_KEYCLOAK_BASE_URL ?? 'https://id.sitecenter.app';
export const KEYCLOAK_REALM = import.meta.env.VITE_KEYCLOAK_REALM ?? 'sitecenter';
export const KEYCLOAK_CLIENT_ID = import.meta.env.VITE_KEYCLOAK_CLIENT_ID ?? 'sitecenter-desktop';

export function keycloakTokenUrl(): string {
	return `${KEYCLOAK_BASE}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/token`;
}

export function keycloakAuthorizeUrl(): string {
	return `${KEYCLOAK_BASE}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/auth`;
}
