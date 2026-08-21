<script lang="ts">
	import { onMount, onDestroy, tick } from 'svelte';
	import { get } from 'svelte/store';
	import { RefreshCw, AlertCircle, FolderOpen } from 'lucide-svelte';
	import { filteredTree, loading, error, refreshData } from '$lib/stores/connections';
	import {
		settings,
		workspaceListAutoRefreshMs,
		saveWorkspaceListAutoRefreshMs,
		WORKSPACE_LIST_AUTO_REFRESH_ALLOWED_MS
	} from '$lib/stores/settings';
	import { accounts, switchAccount } from '$lib/stores/accounts';
	import { pendingScrollTop, scheduleTreeUiSave } from '$lib/stores/treeUiPersistence';
	import SearchBar from './SearchBar.svelte';
	import TreeNodeItem from './TreeNodeItem.svelte';

	const refreshIntervalLabels: Record<number, string> = {
		5000: '5s',
		15000: '15s',
		30000: '30s',
		60000: '1m',
		300000: '5m'
	};

	let treeContent: HTMLDivElement | undefined = undefined;
	let scrollSaveTimer: ReturnType<typeof setTimeout> | null = null;
	let refreshTimer: ReturnType<typeof setInterval> | null = null;

	onMount(() => {
		refreshData();
	});

	onDestroy(() => {
		if (refreshTimer) {
			clearInterval(refreshTimer);
			refreshTimer = null;
		}
	});

	$: {
		const ms = $workspaceListAutoRefreshMs;
		if (refreshTimer) {
			clearInterval(refreshTimer);
			refreshTimer = null;
		}
		refreshTimer = setInterval(() => {
			if (!get(loading)) void refreshData();
		}, ms);
	}

	async function onRefreshIntervalChange(ev: Event) {
		const el = ev.currentTarget as HTMLSelectElement;
		await saveWorkspaceListAutoRefreshMs(Number(el.value));
	}

	async function onAccountChange(ev: Event) {
		const el = ev.currentTarget as HTMLSelectElement;
		await switchAccount(el.value);
	}

	function onTreeScroll() {
		if (!treeContent) return;
		const acc = get(settings).accountCode;
		if (!acc.trim()) return;
		if (scrollSaveTimer) clearTimeout(scrollSaveTimer);
		const top = treeContent.scrollTop;
		scrollSaveTimer = setTimeout(() => {
			scrollSaveTimer = null;
			scheduleTreeUiSave(acc, { treeScrollTop: top });
		}, 300);
	}

	async function restoreScroll(target: number) {
		await tick();
		await new Promise<void>((r) => requestAnimationFrame(() => r()));
		if (!treeContent) return;
		const max = Math.max(0, treeContent.scrollHeight - treeContent.clientHeight);
		treeContent.scrollTop = Math.min(target, max);
	}

	$: if (treeContent && $pendingScrollTop !== null && !$loading) {
		const target = $pendingScrollTop;
		pendingScrollTop.set(null);
		void restoreScroll(target);
	}
</script>

<div class="tree-container">
	<SearchBar />

	<div class="tree-toolbar">
		<div class="toolbar-title-group">
			<span class="toolbar-title">Workspaces</span>
			{#if $accounts.length >= 2}
				<select
					class="account-select"
					value={$settings.accountCode}
					on:change={onAccountChange}
					title="Switch account"
					aria-label="Switch account"
				>
					{#each $accounts as acc (acc.code ?? acc.id)}
						<option value={acc.code}>{acc.name || acc.code || 'Account'}</option>
					{/each}
				</select>
			{/if}
		</div>
		<div class="toolbar-actions">
			<select
				class="refresh-interval-select"
				value={$workspaceListAutoRefreshMs}
				on:change={onRefreshIntervalChange}
				title="Auto-refresh interval"
				aria-label="Auto-refresh interval"
			>
				{#each WORKSPACE_LIST_AUTO_REFRESH_ALLOWED_MS as ms (ms)}
					<option value={ms}>{refreshIntervalLabels[ms] ?? `${ms}ms`}</option>
				{/each}
			</select>
			<button class="refresh-btn" on:click={() => refreshData()} disabled={$loading} title="Refresh">
				<RefreshCw size={14} class={$loading ? 'spinning' : ''} />
			</button>
		</div>
	</div>

	{#if $error}
		<div class="error-banner">
			<AlertCircle size={16} />
			<span>{$error}</span>
		</div>
	{/if}

	<div class="tree-content" bind:this={treeContent} on:scroll={onTreeScroll}>
		{#if $loading && $filteredTree.length === 0}
			<div class="loading-state">
				<RefreshCw size={20} class="spinning" />
				<span>Loading...</span>
			</div>
		{:else if $filteredTree.length === 0}
			<div class="empty-state">
				<FolderOpen size={32} />
				<span>No workspaces found</span>
			</div>
		{:else}
			{#each $filteredTree as node (node.id)}
				<TreeNodeItem {node} />
			{/each}
		{/if}
	</div>
</div>

<style>
	.tree-container {
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden;
	}

	.tree-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 6px 12px;
		border-bottom: 1px solid var(--border);
	}

	.toolbar-title-group {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		flex: 1;
	}

	.toolbar-title {
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-muted);
		flex-shrink: 0;
	}

	.account-select {
		font-size: 11px;
		line-height: 1.2;
		padding: 2px 4px;
		max-width: 140px;
		min-width: 0;
		flex-shrink: 1;
		border-radius: 4px;
		border: 1px solid var(--border);
		background: var(--bg-secondary);
		color: var(--text-primary);
		cursor: pointer;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.account-select:hover {
		border-color: var(--text-muted);
	}

	.toolbar-actions {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.refresh-interval-select {
		font-size: 11px;
		line-height: 1.2;
		padding: 2px 4px;
		max-width: 52px;
		border-radius: 4px;
		border: 1px solid var(--border);
		background: var(--bg-secondary);
		color: var(--text-muted);
		cursor: pointer;
	}

	.refresh-interval-select:hover {
		color: var(--text-primary);
		border-color: var(--text-muted);
	}

	.refresh-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		background: none;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		color: var(--text-muted);
	}

	.refresh-btn:hover {
		background: var(--bg-hover);
		color: var(--text-primary);
	}

	.refresh-btn:disabled {
		cursor: not-allowed;
		opacity: 0.5;
	}

	.tree-content {
		flex: 1;
		min-height: 0;
		overflow-y: scroll;
		overflow-x: hidden;
		padding: 4px 0;
		scrollbar-gutter: stable;
		/* Isolate tree repaints from scrollbar chrome (reduces flicker when row hovers repaint). */
		contain: layout;
	}

	/*
	 * WebKitGTK: draw scrollbars inside the page so they stay visible when the window
	 * loses focus and are not tied to GTK overlay scrollbar hover/fade behavior.
	 */
	.tree-content::-webkit-scrollbar {
		width: 10px;
	}

	.tree-content::-webkit-scrollbar-track {
		background: var(--bg-secondary);
		border-left: 1px solid var(--border);
	}

	.tree-content::-webkit-scrollbar-thumb {
		background: var(--text-muted);
		border-radius: 5px;
		border: 2px solid transparent;
		background-clip: padding-box;
	}

	.tree-content::-webkit-scrollbar-thumb:hover {
		background: var(--text-secondary);
		border-radius: 5px;
		border: 2px solid transparent;
		background-clip: padding-box;
	}

	.error-banner {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 12px;
		background: #fef2f2;
		color: #dc2626;
		font-size: 12px;
		border-bottom: 1px solid #fecaca;
	}

	@media (prefers-color-scheme: dark) {
		.error-banner {
			background: #451a1a;
			color: #f87171;
			border-bottom-color: #7f1d1d;
		}
	}

	.loading-state,
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 40px 20px;
		color: var(--text-muted);
		font-size: 13px;
	}

	:global(.spinning) {
		animation: spin 1s linear infinite;
	}

	@keyframes spin {
		from { transform: rotate(0deg); }
		to { transform: rotate(360deg); }
	}
</style>
