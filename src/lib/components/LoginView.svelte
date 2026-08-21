<script lang="ts">
	import { onMount } from 'svelte';
	import { invoke } from '@tauri-apps/api/core';
	import { Globe, Key, User, ArrowRight, AlertCircle, LogIn, ChevronDown, ChevronUp } from 'lucide-svelte';
	import { get } from 'svelte/store';
	import { saveSettings, settings } from '$lib/stores/settings';
	import { SiteCenterClient } from '$lib/api/client';
	import type { AppSettings, AccountSummary } from '$lib/api/types';
	import { generatePkcePair } from '$lib/auth/pkce';
	import { buildAuthorizeUrl } from '$lib/auth/keycloakTokens';
	import { savePendingOauth, loadPendingOauth, clearPendingOauth } from '$lib/auth/oauthSession';
	import { oauthResume } from '$lib/stores/oauthResume';
	import { authBannerError } from '$lib/stores/authUi';
	import { oauthBrowserPending } from '$lib/stores/oauthBrowserPending';

	export let onComplete: () => void;

	let formData: AppSettings = {
		apiBaseUrl: 'https://sitecenter.app',
		accountCode: '',
		authMode: 'api_token',
		apiToken: '',
		windowsSshClient: 'ssh'
	};

	let connecting = false;
	let errorMsg = '';
	let showAdvanced = false;

	onMount(() => {
		if (loadPendingOauth()) oauthBrowserPending.set(true);
		const s = get(settings);
		if (s.apiBaseUrl.trim()) formData.apiBaseUrl = s.apiBaseUrl;
		if (s.accountCode.trim()) formData.accountCode = s.accountCode;
		formData.windowsSshClient = s.windowsSshClient;
	});

	$: resume = $oauthResume;
	$: banner = $authBannerError;

	function clearBanner() {
		authBannerError.set(null);
	}

	async function handleKeycloakLogin() {
		errorMsg = '';
		clearBanner();
		const apiBaseUrl = formData.apiBaseUrl.trim();
		if (!apiBaseUrl) {
			errorMsg = 'Enter your API base URL.';
			return;
		}

		try {
			const state = crypto.randomUUID();
			const { verifier, challenge } = await generatePkcePair();

			const start = await invoke<{ redirectUri: string }>('oauth_start_listening', {
				expectedState: state
			});

			savePendingOauth({
				state,
				codeVerifier: verifier,
				redirectUri: start.redirectUri,
				apiBaseUrl
			});

			const authUrl = buildAuthorizeUrl({
				redirectUri: start.redirectUri,
				state,
				codeChallenge: challenge
			});

			await invoke('open_url', { url: authUrl });
			oauthBrowserPending.set(true);
		} catch (e) {
			clearPendingOauth();
			oauthBrowserPending.set(false);
			errorMsg = e instanceof Error ? e.message : 'Could not start browser sign-in';
		}
	}

	function cancelPendingOauth() {
		clearPendingOauth();
		oauthBrowserPending.set(false);
	}

	async function pickAccount(acc: AccountSummary) {
		const r = $oauthResume;
		if (!r?.accounts?.length || !acc.code) return;
		errorMsg = '';
		const now = Date.now();
		await saveSettings({
			apiBaseUrl: r.apiBaseUrl.trim(),
			accountCode: acc.code,
			authMode: 'keycloak',
			apiToken: '',
			windowsSshClient: get(settings).windowsSshClient,
			keycloakAccessToken: r.accessToken,
			keycloakRefreshToken: r.refreshToken,
			keycloakAccessExpiresAt: now + r.expiresIn * 1000
		});
		oauthResume.set(null);
		onComplete();
	}

	async function handleApiTokenConnect() {
		connecting = true;
		errorMsg = '';
		clearBanner();

		try {
			const data: AppSettings = {
				...formData,
				authMode: 'api_token',
				apiBaseUrl: formData.apiBaseUrl.trim(),
				accountCode: formData.accountCode.trim(),
				apiToken: formData.apiToken.trim()
			};
			const client = new SiteCenterClient(data.apiBaseUrl, data.accountCode, async () => data.apiToken);
			const ok = await client.testConnection();
			if (ok) {
				await saveSettings(data);
				onComplete();
			} else {
				errorMsg = 'Connection failed. Please check your credentials.';
			}
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Connection failed';
		} finally {
			connecting = false;
		}
	}
</script>

<div class="login-container" class:login-container--pick-account={!!resume}>
	{#if resume}
		<div class="login-header login-header--fixed">
			<div class="logo">SC</div>
			<h2>Choose account</h2>
			<p>Your login is linked to multiple SiteCenter accounts.</p>
		</div>
		<div class="account-list-scroll">
			<ul class="account-list">
				{#each resume.accounts as acc}
					<li>
						<button type="button" class="account-btn" on:click={() => pickAccount(acc)}>
							<span class="account-name">{acc.name || acc.code || 'Account'}</span>
							{#if acc.code}
								<span class="account-code">{acc.code}</span>
							{/if}
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{:else}
		<div class="login-header">
			<div class="logo">SC</div>
			<h2>SiteCenter Desktop</h2>
			<p>Connect with the same login as the website</p>
		</div>

		<div class="login-form">
			{#if banner}
				<div class="error-msg banner">
					<AlertCircle size={14} />
					<span>{banner}</span>
					<button type="button" class="dismiss-banner" on:click={clearBanner}>Dismiss</button>
				</div>
			{/if}

			{#if $oauthBrowserPending}
				<div class="hint-box">
					<p>Complete sign-in in your browser. When you are done, return here — the app will continue automatically.</p>
					<button type="button" class="btn-link" on:click={cancelPendingOauth}>Cancel pending login</button>
				</div>
			{/if}

			<div class="form-group">
				<div class="input-wrapper">
					<Globe size={16} class="input-icon" />
					<input
						type="url"
						bind:value={formData.apiBaseUrl}
						placeholder="API Base URL (e.g. https://sitecenter.app)"
					/>
				</div>
			</div>

			<button
				type="button"
				class="connect-btn primary-kc"
				on:click={handleKeycloakLogin}
				disabled={!formData.apiBaseUrl.trim()}
			>
				<LogIn size={16} />
				Sign in with SiteCenter
			</button>

			<button
				type="button"
				class="advanced-toggle"
				on:click={() => (showAdvanced = !showAdvanced)}
			>
				{#if showAdvanced}
					<ChevronUp size={14} />
				{:else}
					<ChevronDown size={14} />
				{/if}
				Use API token instead
			</button>

			{#if showAdvanced}
				<p class="advanced-hint">For scripts and integrations — create a token in the web app under Integrations.</p>
				<div class="form-group">
					<div class="input-wrapper">
						<User size={16} class="input-icon" />
						<input
							type="text"
							bind:value={formData.accountCode}
							placeholder="Account Code"
						/>
					</div>
				</div>
				<div class="form-group">
					<div class="input-wrapper">
						<Key size={16} class="input-icon" />
						<input
							type="password"
							bind:value={formData.apiToken}
							placeholder="API Token"
						/>
					</div>
				</div>
				{#if errorMsg}
					<div class="error-msg">
						<AlertCircle size={14} />
						<span>{errorMsg}</span>
					</div>
				{/if}
				<button
					class="connect-btn"
					on:click={handleApiTokenConnect}
					disabled={connecting || !formData.apiBaseUrl || !formData.apiToken || !formData.accountCode}
				>
					{#if connecting}
						Connecting...
					{:else}
						Connect with API token
						<ArrowRight size={16} />
					{/if}
				</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.login-container {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		flex: 1;
		min-height: 0;
		width: 100%;
		box-sizing: border-box;
		padding: 32px 24px;
	}

	.login-container--pick-account {
		justify-content: flex-start;
		overflow: hidden;
		padding-top: 24px;
	}

	.login-header--fixed {
		flex-shrink: 0;
	}

	.account-list-scroll {
		flex: 1;
		min-height: 0;
		width: 100%;
		max-width: 320px;
		overflow-y: auto;
		overflow-x: hidden;
		-webkit-overflow-scrolling: touch;
	}

	.login-header {
		text-align: center;
		margin-bottom: 24px;
	}

	.logo {
		width: 48px;
		height: 48px;
		border-radius: 12px;
		background: var(--accent);
		color: white;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 18px;
		font-weight: 700;
		margin: 0 auto 12px;
	}

	h2 {
		margin: 0 0 4px;
		font-size: 18px;
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--text-muted);
		font-size: 13px;
	}

	.login-form {
		width: 100%;
		max-width: 320px;
	}

	.form-group {
		margin-bottom: 12px;
	}

	.input-wrapper {
		position: relative;
	}

	.input-wrapper :global(.input-icon) {
		position: absolute;
		left: 10px;
		top: 50%;
		transform: translateY(-50%);
		color: var(--text-muted);
	}

	.input-wrapper input {
		width: 100%;
		padding: 10px 10px 10px 34px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--bg-secondary);
		color: var(--text-primary);
		font-size: 13px;
		outline: none;
		box-sizing: border-box;
	}

	.input-wrapper input:focus {
		border-color: var(--accent);
		box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.15);
	}

	.error-msg {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 10px;
		border-radius: 6px;
		font-size: 12px;
		margin-bottom: 12px;
		background: #fef2f2;
		color: #dc2626;
		flex-wrap: wrap;
	}

	.error-msg.banner {
		justify-content: space-between;
	}

	.dismiss-banner {
		margin-left: auto;
		background: none;
		border: none;
		color: inherit;
		cursor: pointer;
		font-size: 11px;
		text-decoration: underline;
	}

	@media (prefers-color-scheme: dark) {
		.error-msg {
			background: #451a1a;
			color: #f87171;
		}
	}

	.hint-box {
		font-size: 12px;
		color: var(--text-muted);
		margin-bottom: 12px;
		padding: 8px;
		border-radius: 6px;
		background: var(--bg-secondary);
	}

	.btn-link {
		background: none;
		border: none;
		color: var(--accent);
		cursor: pointer;
		font-size: 12px;
		padding: 0;
		margin-top: 4px;
		text-decoration: underline;
	}

	.connect-btn {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 10px;
		background: var(--accent);
		color: white;
		border: none;
		border-radius: 8px;
		font-size: 14px;
		font-weight: 500;
		cursor: pointer;
		transition: background 0.15s;
	}

	.connect-btn.primary-kc {
		margin-bottom: 12px;
	}

	.connect-btn:hover:not(:disabled) {
		background: var(--accent-hover);
	}

	.connect-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.advanced-toggle {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 8px;
		background: transparent;
		border: 1px dashed var(--border);
		border-radius: 8px;
		font-size: 12px;
		color: var(--text-muted);
		cursor: pointer;
		margin-bottom: 8px;
	}

	.advanced-toggle:hover {
		color: var(--text-primary);
		border-color: var(--text-muted);
	}

	.advanced-hint {
		font-size: 11px;
		color: var(--text-muted);
		margin: 0 0 12px;
		line-height: 1.4;
	}

	.account-list {
		list-style: none;
		padding: 0 0 8px;
		margin: 0;
		width: 100%;
	}

	.account-btn {
		width: 100%;
		text-align: left;
		padding: 12px 14px;
		margin-bottom: 8px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--bg-secondary);
		color: var(--text-primary);
		cursor: pointer;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.account-btn:hover {
		border-color: var(--accent);
	}

	.account-name {
		font-weight: 600;
		font-size: 14px;
	}

	.account-code {
		font-size: 12px;
		color: var(--text-muted);
	}
</style>
