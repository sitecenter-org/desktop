<script lang="ts" context="module">
	import { writable } from 'svelte/store';

	const openSshLoginMenuId = writable<string | null>(null);
</script>

<script lang="ts">
	import { invoke } from '@tauri-apps/api/core';
	import { get } from 'svelte/store';
	import {
		ChevronRight,
		ChevronDown,
		Globe,
		Server as ServerIcon,
		FolderOpen,
		Folder,
		ExternalLink,
		Terminal
	} from 'lucide-svelte';
	import { toggleNode } from '$lib/stores/connections';
	import { settings } from '$lib/stores/settings';
	import type { TreeNode, Site, Server } from '$lib/api/types';
	import { parseSshLogins } from '$lib/api/sshLogins';
	import { sshPortForInvoke } from '$lib/api/sshPort';
	import {
		aggregateGroupStatusDot,
		aggregateGroupStatusTooltip,
		aggregateWorkspaceStatusDot,
		aggregateWorkspaceStatusTooltip
	} from '$lib/ui/monitorStatusDot';
	import SshLoginMenu from './SshLoginMenu.svelte';

	export let node: TreeNode;
	export let depth = 0;

	let sshError = '';
	let sshErrorClearTimer: ReturnType<typeof setTimeout> | null = null;
	let sshButtonEl: HTMLButtonElement | undefined;
	const isWindows = typeof navigator !== 'undefined' && navigator.userAgent.includes('Windows');

	$: hasChildren = node.children && node.children.length > 0;
	$: canExpand = hasChildren || node.type === 'workspace' || node.type === 'sites-group' || node.type === 'servers-group';
	$: hasSsh = !!node.sshHost;
	$: sshLogins = parseSshLogins(node.sshUser);
	$: hasMultipleSshLogins = hasSsh && sshLogins.length > 1;
	$: sshLoginMenuOpen = hasMultipleSshLogins && $openSshLoginMenuId === node.id;
	/** Site/server: SiteCenter app URL; workspace: same via node.url */
	$: externalLinkUrl =
		node.type === 'site' || node.type === 'server' ? node.appConsoleUrl : node.url;
	$: hasExternalLink = !!externalLinkUrl;
	$: isSiteOrServer = node.type === 'site' || node.type === 'server';
	$: isSitesOrServersGroup = node.type === 'sites-group' || node.type === 'servers-group';
	$: isWorkspace = node.type === 'workspace';
	$: groupStatusDot = isSitesOrServersGroup ? aggregateGroupStatusDot(node.children) : null;
	$: groupStatusTooltip =
		isSitesOrServersGroup && groupStatusDot ? aggregateGroupStatusTooltip(node.children) : '';
	$: workspaceStatusDot = isWorkspace ? aggregateWorkspaceStatusDot(node.children) : null;
	$: workspaceStatusTooltip =
		isWorkspace && workspaceStatusDot ? aggregateWorkspaceStatusTooltip(node.children) : '';
	$: rowTitle = [node.label, node.subtitle].filter(Boolean).join(' — ');
	$: statusTooltip =
		node.data && (node.type === 'site' || node.type === 'server')
			? (node.data as Site | Server).monitorStatus?.trim() || 'No monitoring status'
			: '';
	$: if (!hasMultipleSshLogins && $openSshLoginMenuId === node.id) {
		openSshLoginMenuId.set(null);
	}

	function invokeErrorMessage(e: unknown): string {
		if (typeof e === 'string') return e;
		if (e instanceof Error && e.message) return e.message;
		if (e && typeof e === 'object' && 'message' in e) {
			const m = (e as { message?: string }).message;
			if (typeof m === 'string' && m) return m;
		}
		return 'Could not open SSH terminal';
	}

	function showSshError(msg: string) {
		if (sshErrorClearTimer) clearTimeout(sshErrorClearTimer);
		sshError = msg;
		sshErrorClearTimer = setTimeout(() => {
			sshError = '';
			sshErrorClearTimer = null;
		}, 7000);
	}

	function handleToggle() {
		if (canExpand) {
			toggleNode(node.id);
		}
	}

	async function handleOpenExternalLink() {
		if (!externalLinkUrl) return;
		try {
			await invoke('open_url', { url: externalLinkUrl });
		} catch (e) {
			console.error('Failed to open SiteCenter URL:', e);
		}
	}

	function closeSshLoginMenu() {
		if (get(openSshLoginMenuId) === node.id) {
			openSshLoginMenuId.set(null);
		}
	}

	async function openSshWithUser(user: string) {
		if (!node.sshHost) return;
		try {
			await invoke('open_ssh', {
				user,
				host: node.sshHost,
				port: sshPortForInvoke(node.sshPort),
				sshClient: isWindows ? get(settings).windowsSshClient : undefined
			});
			if (sshErrorClearTimer) clearTimeout(sshErrorClearTimer);
			sshError = '';
			sshErrorClearTimer = null;
		} catch (e) {
			console.error('Failed to open SSH:', e);
			showSshError(invokeErrorMessage(e));
		}
	}

	function handleOpenSsh() {
		if (!node.sshHost) return;

		if (sshLogins.length <= 1) {
			closeSshLoginMenu();
			void openSshWithUser(sshLogins[0] || 'root');
			return;
		}

		if (get(openSshLoginMenuId) === node.id) {
			closeSshLoginMenu();
			sshButtonEl?.focus();
			return;
		}

		openSshLoginMenuId.set(node.id);
	}

	function handleChooseSshLogin(login: string) {
		closeSshLoginMenu();
		void openSshWithUser(login);
	}
</script>

<div class="tree-node-block" style="padding-left: {depth * 16 + 4}px">
	<div class="tree-node">
		<button
			class="node-row"
			class:leaf={!canExpand}
			class:node-row--site-server={isSiteOrServer}
			on:click={handleToggle}
		>
			{#if canExpand}
				<span class="chevron">
					{#if node.expanded}
						<ChevronDown size={14} />
					{:else}
						<ChevronRight size={14} />
					{/if}
				</span>
			{:else}
				<span class="chevron-placeholder"></span>
			{/if}

			{#if isSiteOrServer && node.statusDot}
				<span class="status-dot status-dot--{node.statusDot}" title={statusTooltip} aria-hidden="true"></span>
			{:else if isSiteOrServer}
				<span class="status-dot-spacer" aria-hidden="true"></span>
			{:else if isSitesOrServersGroup && groupStatusDot}
				<span class="status-dot status-dot--{groupStatusDot}" title={groupStatusTooltip} aria-hidden="true"></span>
			{:else if isSitesOrServersGroup}
				<span class="status-dot-spacer" aria-hidden="true"></span>
			{:else if isWorkspace && workspaceStatusDot}
				<span class="status-dot status-dot--{workspaceStatusDot}" title={workspaceStatusTooltip} aria-hidden="true"></span>
			{:else if isWorkspace}
				<span class="status-dot-spacer" aria-hidden="true"></span>
			{/if}

			<span class="node-icon">
				{#if node.type === 'workspace'}
					{#if node.expanded}<FolderOpen size={15} />{:else}<Folder size={15} />{/if}
				{:else if node.type === 'sites-group'}
					<Globe size={14} />
				{:else if node.type === 'servers-group'}
					<ServerIcon size={14} />
				{:else if node.type === 'site'}
					<Globe size={13} />
				{:else if node.type === 'server'}
					<ServerIcon size={13} />
				{/if}
			</span>

			{#if isSiteOrServer}
				<span class="node-text">
					<span class="node-label" title={rowTitle}>{node.label}</span>
					{#if node.subtitle}
						<span class="node-subtitle" title={node.subtitle}>{node.subtitle}</span>
					{/if}
				</span>
			{:else}
				<span class="node-label" title={node.label}>{node.label}</span>
			{/if}
		</button>

		<div class="node-actions">
			{#if hasExternalLink}
				<button
					class="action-btn url-btn"
					on:click|stopPropagation={handleOpenExternalLink}
					title="Open in SiteCenter"
				>
					<ExternalLink size={13} />
				</button>
			{/if}
			{#if hasSsh}
				<button
					bind:this={sshButtonEl}
					class="action-btn ssh-btn"
					on:click|stopPropagation={handleOpenSsh}
					title="Open SSH terminal"
					aria-haspopup={hasMultipleSshLogins ? 'listbox' : undefined}
					aria-expanded={hasMultipleSshLogins ? sshLoginMenuOpen : undefined}
				>
					<Terminal size={13} />
				</button>
			{/if}
		</div>
		{#if sshLoginMenuOpen && sshButtonEl}
			<SshLoginMenu
				logins={sshLogins}
				anchorEl={sshButtonEl}
				returnFocusEl={sshButtonEl}
				onChoose={handleChooseSshLogin}
				onClose={closeSshLoginMenu}
			/>
		{/if}
	</div>
	{#if sshError}
		<div class="ssh-error" role="alert">{sshError}</div>
	{/if}
	{#if node.loadError}
		<div class="load-error" role="alert">{node.loadError}</div>
	{/if}
</div>

{#if node.expanded && hasChildren}
	{#each node.children as child (child.id)}
		<svelte:self node={child} depth={depth + 1} />
	{/each}
{/if}

<style>
	.tree-node-block {
		display: flex;
		flex-direction: column;
		min-height: 30px;
	}

	.tree-node {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 30px;
	}

	.tree-node-block:hover > .tree-node {
		background: var(--bg-hover);
	}

	.node-row {
		display: flex;
		align-items: center;
		gap: 4px;
		background: none;
		border: none;
		color: var(--text-primary);
		cursor: pointer;
		padding: 4px 0;
		font-size: 13px;
		font-weight: 500;
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
		flex: 1;
		min-width: 0;
		text-align: left;
	}

	/* Keep weight identical on hover (WebKit/GTK can shift subpixel AA when row background / sibling opacity changes). */
	.tree-node-block:hover .node-row,
	.node-row:hover {
		font-weight: 500;
	}

	.node-row--site-server {
		align-items: center;
		min-height: 32px;
	}

	.node-row.leaf {
		cursor: default;
	}

	.status-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		flex-shrink: 0;
		box-sizing: border-box;
		margin-right: 4px;
	}

	.status-dot-spacer {
		width: 8px;
		height: 8px;
		flex-shrink: 0;
		margin-right: 4px;
	}

	.status-dot--gray {
		background: #9ca3af;
	}

	.status-dot--green {
		background: #16a34a;
	}

	.status-dot--orange {
		background: #ea580c;
	}

	.status-dot--red {
		background: #dc2626;
	}

	.node-text {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		min-width: 0;
		gap: 1px;
	}

	.node-subtitle {
		font-size: 11px;
		line-height: 1.2;
		font-weight: 400;
		color: var(--text-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 100%;
	}

	@media (prefers-color-scheme: dark) {
		.status-dot--gray {
			background: #6b7280;
		}

		.status-dot--green {
			background: #4ade80;
		}

		.status-dot--orange {
			background: #fb923c;
		}

		.status-dot--red {
			background: #f87171;
		}
	}

	.chevron {
		display: flex;
		align-items: center;
		color: var(--text-muted);
		width: 16px;
		flex-shrink: 0;
	}

	.chevron-placeholder {
		width: 16px;
		flex-shrink: 0;
	}

	.node-icon {
		display: flex;
		align-items: center;
		color: var(--text-secondary);
		flex-shrink: 0;
	}

	.node-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: inherit;
	}

	.node-actions {
		display: flex;
		gap: 2px;
		padding-right: 8px;
		opacity: 0;
		pointer-events: none;
		/* No opacity transition: animating opacity on rows repaints the scroll area and flickers scrollbars on WebKitGTK. */
	}

	.tree-node-block:hover .node-actions {
		opacity: 1;
		pointer-events: auto;
	}

	.action-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		background: transparent;
		color: var(--text-secondary);
		transition: background-color 0.12s ease, color 0.12s ease;
	}

	.action-btn:hover {
		background: var(--accent);
		color: white;
	}

	.ssh-btn:hover {
		background: #16a34a;
	}

	.ssh-error {
		font-size: 11px;
		line-height: 1.35;
		color: #dc2626;
		padding: 4px 8px 6px 28px;
		max-width: 100%;
		box-sizing: border-box;
		word-break: break-word;
	}

	.load-error {
		font-size: 11px;
		line-height: 1.35;
		color: #dc2626;
		padding: 4px 8px 6px 28px;
		max-width: 100%;
		box-sizing: border-box;
		word-break: break-word;
	}

	@media (prefers-color-scheme: dark) {
		.ssh-error,
		.load-error {
			color: #f87171;
		}
	}
</style>
