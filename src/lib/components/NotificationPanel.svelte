<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { invoke } from '@tauri-apps/api/core';
	import { Bell, ExternalLink } from 'lucide-svelte';
	import { notifications, unreadCount, markRead, markAllRead } from '$lib/stores/notifications';
	import type { SiteCenterClient } from '$lib/api/client';

	export let client: SiteCenterClient;

	let open = false;
	let panelEl: HTMLDivElement | undefined;

	function toggle(ev: MouseEvent) {
		ev.stopPropagation();
		open = !open;
	}

	function handleClickOutside(ev: MouseEvent) {
		if (open && panelEl && !panelEl.contains(ev.target as Node)) {
			open = false;
		}
	}

	onMount(() => {
		window.addEventListener('click', handleClickOutside);
	});

	onDestroy(() => {
		window.removeEventListener('click', handleClickOutside);
	});

	function relativeTime(created: string | undefined): string {
		if (!created) return '';
		const ms = Date.now() - new Date(created).getTime();
		const s = Math.floor(ms / 1000);
		if (s < 60) return 'just now';
		const m = Math.floor(s / 60);
		if (m < 60) return `${m}m ago`;
		const h = Math.floor(m / 60);
		if (h < 24) return `${h}h ago`;
		return `${Math.floor(h / 24)}d ago`;
	}

	async function handleMarkRead(uuid: string) {
		await markRead(client, [uuid]);
	}

	async function handleMarkAllRead() {
		await markAllRead(client);
	}

	async function handleOpenUrl(url: string, uuid: string) {
		await markRead(client, [uuid]);
		try {
			await invoke('open_url', { url });
		} catch (e) {
			console.error('Failed to open URL:', e);
		}
	}
</script>

<div class="notif-wrapper" bind:this={panelEl}>
	<button type="button" class="notif-bell" on:click={toggle} title="Notifications">
		<Bell size={15} />
		{#if $unreadCount > 0}
			<span class="notif-badge">{$unreadCount > 99 ? '99+' : $unreadCount}</span>
		{/if}
	</button>

	{#if open}
		<div class="notif-dropdown">
			<div class="notif-header">
				<span class="notif-header-title">Notifications</span>
				{#if $unreadCount > 0}
					<button type="button" class="notif-read-all" on:click={handleMarkAllRead}>
						Mark all read
					</button>
				{/if}
			</div>

			{#if $notifications.length === 0}
				<div class="notif-empty">No notifications</div>
			{:else}
				<div class="notif-list">
					{#each $notifications as notif (notif.uuid)}
						<div class="notif-item" class:notif-unread={!notif.viewed}>
							<div class="notif-body">
								<span class="notif-title">{notif.notification.title ?? 'Notification'}</span>
								{#if notif.notification.info}
									<span class="notif-info">{notif.notification.info}</span>
								{/if}
								<div class="notif-footer">
									<span class="notif-time">{relativeTime(notif.notification.created)}</span>
									{#if notif.notification.url}
										<button
											type="button"
											class="notif-details"
											on:click={() => handleOpenUrl(notif.notification.url!, notif.uuid)}
										>
											details <ExternalLink size={11} />
										</button>
									{/if}
								</div>
							</div>
							{#if !notif.viewed}
								<button
									type="button"
									class="notif-mark-btn"
									title="Mark as read"
									on:click={() => handleMarkRead(notif.uuid)}
								>
									✓
								</button>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.notif-wrapper {
		position: relative;
	}

	.notif-bell {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
		padding: 0;
		background: transparent;
		border: none;
		border-radius: 4px;
		color: var(--text-muted);
		cursor: pointer;
	}

	.notif-bell:hover {
		background: var(--bg-hover);
		color: var(--text-primary);
	}

	.notif-badge {
		position: absolute;
		top: 1px;
		right: 1px;
		min-width: 14px;
		height: 14px;
		padding: 0 3px;
		background: #e53e3e;
		color: #fff;
		font-size: 9px;
		font-weight: 700;
		line-height: 14px;
		border-radius: 7px;
		text-align: center;
		pointer-events: none;
	}

	.notif-dropdown {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		width: 300px;
		max-height: 380px;
		background: var(--bg-secondary);
		border: 1px solid var(--border);
		border-radius: 6px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
		display: flex;
		flex-direction: column;
		z-index: 50;
		overflow: hidden;
	}

	.notif-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 12px;
		border-bottom: 1px solid var(--border);
		flex-shrink: 0;
	}

	.notif-header-title {
		font-size: 12px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.03em;
		color: var(--text-muted);
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
	}

	.notif-read-all {
		font-size: 11px;
		color: var(--text-muted);
		background: transparent;
		border: none;
		cursor: pointer;
		padding: 0;
	}

	.notif-read-all:hover {
		color: var(--text-primary);
	}

	.notif-empty {
		padding: 20px 12px;
		text-align: center;
		font-size: 12px;
		color: var(--text-muted);
	}

	.notif-list {
		overflow-y: auto;
		flex: 1;
	}

	.notif-item {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		padding: 8px 12px;
		border-bottom: 1px solid var(--border);
	}

	.notif-item:last-child {
		border-bottom: none;
	}

	.notif-unread {
		background: color-mix(in srgb, var(--accent) 6%, var(--bg-secondary));
	}

	.notif-body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.notif-title {
		font-size: 13px;
		font-weight: 600;
		color: var(--text-primary);
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
		white-space: normal;
		word-break: break-word;
		line-height: 1.35;
	}

	.notif-info {
		font-size: 11px;
		color: var(--text-muted);
		white-space: pre-wrap;
		word-break: break-word;
		line-height: 1.35;
	}

	.notif-footer {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 2px;
	}

	.notif-time {
		font-size: 10px;
		color: var(--text-muted);
		opacity: 0.7;
	}

	.notif-details {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		font-size: 10px;
		color: var(--text-muted);
		background: transparent;
		border: none;
		padding: 0;
		cursor: pointer;
	}

	.notif-details:hover {
		color: var(--accent);
		text-decoration: underline;
	}

	.notif-mark-btn {
		flex-shrink: 0;
		width: 20px;
		height: 20px;
		padding: 0;
		background: transparent;
		border: 1px solid var(--border);
		border-radius: 3px;
		color: var(--text-muted);
		font-size: 11px;
		cursor: pointer;
		line-height: 1;
	}

	.notif-mark-btn:hover {
		background: var(--bg-hover);
		color: var(--text-primary);
	}
</style>
