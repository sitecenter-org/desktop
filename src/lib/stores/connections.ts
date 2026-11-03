import { writable, derived, get } from 'svelte/store';
import type { TreeNode, Workspace, Site, Server } from '$lib/api/types';
import { normalizeSshPort } from '$lib/api/sshPort';
import { monitorStatusToDot } from '$lib/ui/monitorStatusDot';
import { SiteCenterClient } from '$lib/api/client';
import { getValidAccessToken } from '$lib/auth/accessToken';
import { settings } from './settings';
import { loadAccountTreeUi, pendingScrollTop, scheduleTreeUiSave } from './treeUiPersistence';

export const treeData = writable<TreeNode[]>([]);
export const searchQuery = writable('');
export const loading = writable(false);
export const error = writable<string | null>(null);

type WorkspaceChildLoadErrors = {
	sites?: string;
	servers?: string;
};

export const filteredTree = derived([treeData, searchQuery], ([$treeData, $searchQuery]) => {
	if (!$searchQuery.trim()) return $treeData;
	const query = $searchQuery.toLowerCase();
	return filterTree($treeData, query);
});

function leafMatchesQuery(node: TreeNode, q: string): boolean {
	if (node.label.toLowerCase().includes(q)) return true;
	if (node.subtitle?.toLowerCase().includes(q)) return true;
	if (node.type === 'site') {
		const s = node.data as Site | undefined;
		if (s?.monitorStatus?.toLowerCase().includes(q)) return true;
	}
	if (node.type === 'server') {
		const s = node.data as Server | undefined;
		if (s?.monitorStatus?.toLowerCase().includes(q)) return true;
	}
	return false;
}

function filterTree(nodes: TreeNode[], query: string): TreeNode[] {
	return nodes
		.map((node) => {
			if (node.type === 'workspace' || node.type === 'sites-group' || node.type === 'servers-group') {
				const filteredChildren = filterTree(node.children, query);
				if (filteredChildren.length > 0) {
					return { ...node, children: filteredChildren, expanded: true };
				}
				if (node.label.toLowerCase().includes(query)) {
					return { ...node, expanded: true };
				}
				return null;
			}
			if (node.type === 'site' || node.type === 'server') {
				return leafMatchesQuery(node, query) ? node : null;
			}
			if (node.label.toLowerCase().includes(query)) {
				return node;
			}
			return null;
		})
		.filter((n): n is TreeNode => n !== null);
}

function nonEmpty(s: string | undefined | null): string | undefined {
	const t = s?.trim();
	return t || undefined;
}

function siteSubtitle(site: Site, titleLine: string): string | undefined {
	const hostLine = nonEmpty(site.hostname) || nonEmpty(site.domain);
	if (!hostLine) return undefined;
	if (hostLine === titleLine) return undefined;
	return hostLine;
}

function serverSubtitle(server: Server, titleLine: string): string | undefined {
	const hostLine =
		nonEmpty(server.hostName) || nonEmpty(server.host) || nonEmpty(server.ip);
	if (!hostLine) return undefined;
	if (hostLine === titleLine) return undefined;
	return hostLine;
}

function errorMessage(e: unknown): string {
	if (e instanceof Error && e.message) return e.message;
	if (typeof e === 'string' && e.trim()) return e;
	return 'Failed to load';
}

function buildTree(
	workspaces: Workspace[],
	sitesMap: Map<number, Site[]>,
	serversMap: Map<number, Server[]>,
	loadErrorsMap: Map<number, WorkspaceChildLoadErrors>,
	apiBaseUrl: string,
	accountCode: string
): TreeNode[] {
	const base = apiBaseUrl.replace(/\/$/, '');
	return workspaces.map((ws) => {
		const sites = sitesMap.get(ws.id) || [];
		const servers = serversMap.get(ws.id) || [];
		const loadErrors = loadErrorsMap.get(ws.id);

		const wsIdSeg = encodeURIComponent(String(ws.id));
		const accSeg = encodeURIComponent(accountCode);

		const siteNodes: TreeNode[] = sites.map((site) => {
			const label =
				nonEmpty(site.title) ||
				nonEmpty(site.name) ||
				nonEmpty(site.domain) ||
				`Site ${site.id}`;
			return {
				id: `site-${site.id}`,
				label,
				subtitle: siteSubtitle(site, label),
				statusDot: monitorStatusToDot(site.monitorStatus),
				type: 'site' as const,
				expanded: false,
				children: [],
				data: site,
				url: site.url || (site.domain ? `https://${site.domain}` : undefined),
				appConsoleUrl: `${base}/app/account/${accSeg}/ws/${wsIdSeg}/sites/${encodeURIComponent(String(site.id))}/`,
				sshHost: site.sshHost,
				sshUser: site.sshUser || 'root',
				sshPort: normalizeSshPort(site.sshPort)
			};
		});

		const serverNodes: TreeNode[] = servers.map((server) => {
			const label =
				nonEmpty(server.title) ||
				nonEmpty(server.name) ||
				nonEmpty(server.hostName) ||
				nonEmpty(server.host) ||
				nonEmpty(server.ip) ||
				`Server ${server.id}`;
			return {
				id: `server-${server.id}`,
				label,
				subtitle: serverSubtitle(server, label),
				statusDot: monitorStatusToDot(server.monitorStatus),
				type: 'server' as const,
				expanded: false,
				children: [],
				data: server,
				appConsoleUrl: `${base}/app/account/${accSeg}/ws/${wsIdSeg}/servers/${encodeURIComponent(String(server.id))}/`,
				sshHost:
					nonEmpty(server.sshHost) ||
					nonEmpty(server.ip) ||
					nonEmpty(server.hostName) ||
					nonEmpty(server.host),
				sshUser: server.sshUser || 'root',
				sshPort: normalizeSshPort(server.sshPort)
			};
		});

		const children: TreeNode[] = [];
		if (siteNodes.length > 0 || loadErrors?.sites) {
			children.push({
				id: `ws-${ws.id}-sites`,
				label: loadErrors?.sites ? 'Sites (error)' : `Sites (${siteNodes.length})`,
				type: 'sites-group',
				expanded: true,
				children: siteNodes,
				loadError: loadErrors?.sites
			});
		}
		if (serverNodes.length > 0 || loadErrors?.servers) {
			children.push({
				id: `ws-${ws.id}-servers`,
				label: loadErrors?.servers ? 'Servers (error)' : `Servers (${serverNodes.length})`,
				type: 'servers-group',
				expanded: true,
				children: serverNodes,
				loadError: loadErrors?.servers
			});
		}

		return {
			id: `ws-${ws.id}`,
			label: ws.name || ws.code,
			type: 'workspace' as const,
			expanded: true,
			children,
			data: ws,
			url: `${base}/app/account/${encodeURIComponent(accountCode)}/ws/${encodeURIComponent(String(ws.id))}/`
		};
	});
}

function collectExpansionMap(nodes: TreeNode[], out: Record<string, boolean> = {}): Record<string, boolean> {
	for (const n of nodes) {
		out[n.id] = n.expanded;
		if (n.children.length) collectExpansionMap(n.children, out);
	}
	return out;
}

function applySavedExpansion(nodes: TreeNode[], saved: Record<string, boolean>): TreeNode[] {
	return nodes.map((n) => ({
		...n,
		expanded: saved[n.id] !== undefined ? saved[n.id]! : n.expanded,
		children: n.children.length ? applySavedExpansion(n.children, saved) : n.children
	}));
}

export async function refreshData(): Promise<void> {
	const currentSettings = get(settings);
	const tokenReady =
		currentSettings.authMode === 'api_token'
			? !!currentSettings.apiToken?.trim()
			: !!(currentSettings.keycloakAccessToken?.trim() && currentSettings.keycloakRefreshToken?.trim());
	if (!currentSettings.apiBaseUrl || !currentSettings.accountCode || !tokenReady) {
		error.set('Please configure API settings first');
		return;
	}

	if (get(loading)) return;

	loading.set(true);
	error.set(null);

	try {
		const client = new SiteCenterClient(
			currentSettings.apiBaseUrl,
			currentSettings.accountCode,
			getValidAccessToken
		);
		const workspaces = await client.getWorkspaces();

		const sitesMap = new Map<number, Site[]>();
		const serversMap = new Map<number, Server[]>();
		const loadErrorsMap = new Map<number, WorkspaceChildLoadErrors>();
		let failedChildRequests = 0;

		await Promise.all(
			workspaces.map(async (ws) => {
				const [sitesResult, serversResult] = await Promise.allSettled([
					client.getSites(ws.id),
					client.getServers(ws.id)
				] as const);

				const loadErrors: WorkspaceChildLoadErrors = {};
				if (sitesResult.status === 'fulfilled') {
					const sites = sitesResult.value;
					sitesMap.set(ws.id, sites);
				} else {
					failedChildRequests += 1;
					loadErrors.sites = errorMessage(sitesResult.reason);
					console.error(`Failed to load sites for workspace ${ws.name}:`, sitesResult.reason);
				}

				if (serversResult.status === 'fulfilled') {
					const servers = serversResult.value;
					serversMap.set(ws.id, servers);
				} else {
					failedChildRequests += 1;
					loadErrors.servers = errorMessage(serversResult.reason);
					console.error(`Failed to load servers for workspace ${ws.name}:`, serversResult.reason);
				}

				if (loadErrors.sites || loadErrors.servers) {
					loadErrorsMap.set(ws.id, loadErrors);
				}
			})
		);

		const accountCode = currentSettings.accountCode;
		const savedUi = await loadAccountTreeUi(accountCode);
		let nodes = buildTree(workspaces, sitesMap, serversMap, loadErrorsMap, currentSettings.apiBaseUrl, currentSettings.accountCode);
		if (savedUi?.expansion && Object.keys(savedUi.expansion).length > 0) {
			nodes = applySavedExpansion(nodes, savedUi.expansion);
		}
		treeData.set(nodes);
		if (failedChildRequests > 0) {
			error.set(`Some sites or servers failed to load (${failedChildRequests} request${failedChildRequests === 1 ? '' : 's'})`);
		}
		if (savedUi?.searchQuery !== undefined) {
			searchQuery.set(savedUi.searchQuery);
		}
		if (typeof savedUi?.treeScrollTop === 'number') {
			pendingScrollTop.set(savedUi.treeScrollTop);
		} else {
			pendingScrollTop.set(null);
		}
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Failed to fetch data';
		error.set(message);
	} finally {
		loading.set(false);
	}
}

export function toggleNode(nodeId: string): void {
	treeData.update((nodes) => toggleNodeInTree(nodes, nodeId));
	const acc = get(settings).accountCode;
	if (acc.trim()) {
		scheduleTreeUiSave(acc, { expansion: collectExpansionMap(get(treeData)) });
	}
}

function toggleNodeInTree(nodes: TreeNode[], nodeId: string): TreeNode[] {
	return nodes.map((node) => {
		if (node.id === nodeId) {
			return { ...node, expanded: !node.expanded };
		}
		if (node.children.length > 0) {
			return { ...node, children: toggleNodeInTree(node.children, nodeId) };
		}
		return node;
	});
}
