<script lang="ts">
	import { onMount } from 'svelte';
	import { get } from 'svelte/store';
	import { invoke } from '@tauri-apps/api/core';
	import type { UnlistenFn } from '@tauri-apps/api/event';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import { Pin, PinOff, Settings, ExternalLink } from 'lucide-svelte';
	import { loadSettings, isConfigured, settings } from '$lib/stores/settings';
	import { loadAccounts } from '$lib/stores/accounts';
	import { refreshData, error as connectionsError } from '$lib/stores/connections';
	import { tryCompleteOAuthLogin, subscribeOAuthCallbackReceived } from '$lib/auth/oauthFlow';
	import { authBannerError } from '$lib/stores/authUi';
	import { oauthBrowserPending } from '$lib/stores/oauthBrowserPending';
	import { startNotificationPolling, stopNotificationPolling } from '$lib/stores/notifications';
	import { SiteCenterClient } from '$lib/api/client';
	import { getValidAccessToken } from '$lib/auth/accessToken';
	import TreeMenu from '$lib/components/TreeMenu.svelte';
	import SettingsView from '$lib/components/SettingsView.svelte';
	import LoginView from '$lib/components/LoginView.svelte';
	import NotificationPanel from '$lib/components/NotificationPanel.svelte';

	let view: 'loading' | 'login' | 'tree' | 'settings' = 'loading';
	let alwaysOnTop = false;
	let notifClient: SiteCenterClient | null = null;
	let notifAccountCode = '';

	function buildNotifClient(): SiteCenterClient {
		const s = get(settings);
		return new SiteCenterClient(s.apiBaseUrl, s.accountCode, getValidAccessToken);
	}

	function startNotifs() {
		notifClient = buildNotifClient();
		notifAccountCode = get(settings).accountCode;
		startNotificationPolling(notifClient);
	}

	$: if (view === 'tree' && $isConfigured && $settings.accountCode !== notifAccountCode) {
		stopNotificationPolling();
		startNotifs();
	}

	$: if ((view === 'tree' || view === 'settings') && !$isConfigured) {
		connectionsError.set(null);
		stopNotificationPolling();
		view = 'login';
	}

	async function syncAlwaysOnTop() {
		try {
			alwaysOnTop = await getCurrentWindow().isAlwaysOnTop();
		} catch (e) {
			console.error('Failed to read always-on-top state:', e);
		}
	}

	async function toggleAlwaysOnTop(ev: MouseEvent) {
		ev.preventDefault();
		ev.stopPropagation();
		try {
			const win = getCurrentWindow();
			const next = !alwaysOnTop;
			await win.setAlwaysOnTop(next);
			alwaysOnTop = next;
		} catch (e) {
			console.error('Failed to set always-on-top:', e);
		}
	}

	onMount(() => {
		let unlisten: UnlistenFn | undefined;

		const finishOAuthFromBrowser = async () => {
			try {
				const result = await tryCompleteOAuthLogin();
				if (result === 'skipped') return;
				oauthBrowserPending.set(false);
				await loadSettings();
				if (get(isConfigured)) {
					view = 'tree';
					refreshData();
					void loadAccounts();
					startNotifs();
				}
			} catch (e) {
				oauthBrowserPending.set(false);
				authBannerError.set(e instanceof Error ? e.message : String(e));
			}
		};

		const setup = async () => {
			unlisten = await subscribeOAuthCallbackReceived(finishOAuthFromBrowser);

			authBannerError.set(null);
			try {
				const result = await tryCompleteOAuthLogin();
				if (result === 'handled') {
					oauthBrowserPending.set(false);
				}
			} catch (e) {
				oauthBrowserPending.set(false);
				authBannerError.set(e instanceof Error ? e.message : String(e));
			}
			await loadSettings();
			view = $isConfigured ? 'tree' : 'login';
			if ($isConfigured) {
				void loadAccounts();
				startNotifs();
			}
			void syncAlwaysOnTop();
		};

		void setup();

		return () => {
			unlisten?.();
		};
	});

	function handleLoginComplete() {
		view = 'tree';
		refreshData();
		void loadAccounts();
		startNotifs();
	}

	function openSettings() {
		view = 'settings';
	}

	function closeSettings() {
		view = $isConfigured ? 'tree' : 'login';
		if ($isConfigured) {
			refreshData();
		}
	}

	async function handleOpenSiteCenter(ev: MouseEvent) {
		ev.preventDefault();
		ev.stopPropagation();
		const base = get(settings).apiBaseUrl?.trim();
		if (!base) return;
		try {
			await invoke('open_url', { url: base });
		} catch (e) {
			console.error('Failed to open SiteCenter URL:', e);
		}
	}
</script>

<div class="app-shell">
	{#if view === 'loading'}
		<div class="loading-screen">
			<div class="logo">SC</div>
		</div>
	{:else if view === 'login'}
		<div class="login-route">
			<LoginView onComplete={handleLoginComplete} />
		</div>
	{:else if view === 'settings'}
		<SettingsView onBack={closeSettings} />
	{:else}
		<div class="main-view">
			<div class="title-bar" data-tauri-drag-region>
				<button
					type="button"
					class="app-title app-title-link"
					on:click|stopPropagation={handleOpenSiteCenter}
					title="Open SiteCenter.app in browser"
				>
					SiteCenter.app <ExternalLink size={12} />
				</button>
				<div class="title-bar-actions">
					{#if notifClient}
						<NotificationPanel client={notifClient} />
					{/if}
					<button
						type="button"
						class="settings-btn"
						class:active={alwaysOnTop}
						on:click|stopPropagation={toggleAlwaysOnTop}
						title={alwaysOnTop ? 'Disable always on top' : 'Always on top'}
					>
						{#if alwaysOnTop}
							<PinOff size={15} />
						{:else}
							<Pin size={15} />
						{/if}
					</button>
					<button
						type="button"
						class="settings-btn"
						on:click|stopPropagation={openSettings}
						title="Settings"
					>
						<Settings size={15} />
					</button>
				</div>
			</div>
			<TreeMenu />
		</div>
	{/if}
</div>

<style>
	@import './+page.css';
</style>
