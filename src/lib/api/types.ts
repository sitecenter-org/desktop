export type StatusDot = 'gray' | 'green' | 'orange' | 'red';

export interface Workspace {
	id: number;
	name: string;
	code: string;
	description?: string;
}

export interface Site {
	id: number;
	name: string;
	/** API / BaseEntityDTO field (preferred over name for display) */
	title?: string;
	domain?: string;
	hostname?: string;
	url?: string;
	monitorStatus?: string;
	sshHost?: string;
	sshUser?: string;
	sshPort?: number | string;
}

export interface Server {
	id: number;
	name: string;
	title?: string;
	host?: string;
	hostName?: string;
	ip?: string;
	sshHost?: string;
	monitorStatus?: string;
	sshUser?: string;
	sshPort?: number | string;
}

export interface NotificationContent {
	title?: string;
	info?: string;
	html?: string;
	url?: string;
	created?: string;
}

export interface NotificationForUser {
	uuid: string;
	viewed: boolean;
	notification: NotificationContent;
}

export interface PagedResponse<T> {
	content: T[];
	totalElements: number;
}

export type AuthMode = 'keycloak' | 'api_token';
export type WindowsSshClient = 'ssh' | 'putty_pageant';

export interface AccountSummary {
	id?: string;
	code?: string;
	name?: string;
	description?: string;
	active?: boolean;
}

export interface AppSettings {
	apiBaseUrl: string;
	accountCode: string;
	authMode: AuthMode;
	/** Used when authMode === 'api_token' */
	apiToken: string;
	windowsSshClient: WindowsSshClient;
	/** Keycloak session (authMode === 'keycloak') */
	keycloakRefreshToken?: string;
	keycloakAccessToken?: string;
	/** Epoch milliseconds */
	keycloakAccessExpiresAt?: number;
}

export interface TreeNode {
	id: string;
	label: string;
	type: 'workspace' | 'sites-group' | 'servers-group' | 'site' | 'server';
	expanded: boolean;
	children: TreeNode[];
	data?: Workspace | Site | Server;
	/** Hostname / IP line under title for site & server leaves */
	subtitle?: string;
	loadError?: string;
	statusDot?: StatusDot;
	url?: string;
	/** SiteCenter web app deep link for site/server/workspace rows */
	appConsoleUrl?: string;
	sshHost?: string;
	sshUser?: string;
	sshPort?: number;
}
