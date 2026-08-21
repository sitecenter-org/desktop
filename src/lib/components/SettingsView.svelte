<script lang="ts">
	import { onMount } from 'svelte';
	import { get } from 'svelte/store';
	import { invoke } from '@tauri-apps/api/core';
	import { getVersion } from '@tauri-apps/api/app';
	import { ArrowLeft, Save, Trash2, CheckCircle, AlertCircle } from 'lucide-svelte';
	import { settings, saveSettings, clearSettings } from '$lib/stores/settings';
	import { SiteCenterClient } from '$lib/api/client';
	import { getValidAccessToken } from '$lib/auth/accessToken';
	import type { AppSettings } from '$lib/api/types';
	import { version as packageVersion } from '../../../package.json';

	export let onBack: () => void;

	let formData: AppSettings = get(settings);
	let testStatus: 'idle' | 'testing' | 'success' | 'error' = 'idle';
	let testMessage = '';
	let isWindows = false;
	let appVersion = '';

	onMount(() => {
		formData = { ...get(settings) };
		void detectPlatform();
		void loadVersion();
	});

	async function detectPlatform() {
		try {
			isWindows = (await invoke<string>('get_platform')) === 'windows';
		} catch (e) {
			console.error('Failed to detect platform:', e);
		}
	}

	async function loadVersion() {
		try {
			appVersion = await getVersion();
		} catch (e) {
			appVersion = packageVersion;
			console.error('Failed to read Tauri app version:', e);
		}
	}

	async function handleSave() {
		await saveSettings(formData);
		onBack();
	}

	function tokenProviderForTest(): () => Promise<string> {
		if (formData.authMode === 'api_token') {
			const t = formData.apiToken;
			return async () => t;
		}
		return getValidAccessToken;
	}

	async function handleTest() {
		testStatus = 'testing';
		testMessage = '';
		try {
			const client = new SiteCenterClient(
				formData.apiBaseUrl,
				formData.accountCode,
				tokenProviderForTest()
			);
			const ok = await client.testConnection();
			if (ok) {
				testStatus = 'success';
				testMessage = 'Connection successful!';
			} else {
				testStatus = 'error';
				testMessage = 'Connection failed. Check your settings.';
			}
		} catch (e) {
			testStatus = 'error';
			testMessage = e instanceof Error ? e.message : 'Connection failed';
		}
	}

	async function handleClear() {
		await clearSettings();
		formData = {
			apiBaseUrl: '',
			accountCode: '',
			authMode: 'keycloak',
			apiToken: '',
			windowsSshClient: 'ssh'
		};
		testStatus = 'idle';
		testMessage = '';
	}

	function canSave(): boolean {
		if (!formData.apiBaseUrl?.trim() || !formData.accountCode?.trim()) return false;
		if (formData.authMode === 'api_token') return !!formData.apiToken?.trim();
		return !!(formData.keycloakRefreshToken?.trim() && formData.keycloakAccessToken?.trim());
	}

	function canTest(): boolean {
		if (!formData.apiBaseUrl?.trim() || !formData.accountCode?.trim()) return false;
		if (formData.authMode === 'api_token') return !!formData.apiToken?.trim();
		return !!(formData.keycloakAccessToken?.trim() || formData.keycloakRefreshToken?.trim());
	}
</script>

<div class="settings-container">
	<div class="settings-header">
		<button class="back-btn" on:click={onBack}>
			<ArrowLeft size={16} />
		</button>
		<span class="header-title">Settings</span>
	</div>

	<div class="settings-form">
		<div class="form-group">
			<label for="apiBaseUrl">API Base URL</label>
			<input
				id="apiBaseUrl"
				type="url"
				bind:value={formData.apiBaseUrl}
				placeholder="https://sitecenter.app"
			/>
		</div>

		<div class="form-group">
			<label for="accountCode">Account Code</label>
			<input
				id="accountCode"
				type="text"
				bind:value={formData.accountCode}
				placeholder="your-account-code"
			/>
		</div>

		{#if formData.authMode === 'keycloak'}
			<div class="form-group readonly-note">
				<span class="form-hint">Signed in with SiteCenter (Keycloak). Tokens are stored on this device.</span>
			</div>
		{:else}
			<div class="form-group">
				<label for="apiToken">API Token</label>
				<input
					id="apiToken"
					type="password"
					bind:value={formData.apiToken}
					placeholder="Paste your API token"
				/>
				<span class="form-hint">From Integrations in the SiteCenter web app</span>
			</div>
		{/if}

		{#if isWindows}
			<div class="form-group">
				<label for="windowsSshClient">SSH Client (Windows)</label>
				<select id="windowsSshClient" bind:value={formData.windowsSshClient}>
					<option value="ssh">OpenSSH</option>
					<option value="putty_pageant">PuTTY + Pageant</option>
				</select>
				<span class="form-hint">Choose how the SSH button opens connections on Windows. PuTTY must be installed and available on PATH; Pageant should already be running if you use that mode.</span>
			</div>
		{/if}

		{#if testMessage}
			<div class="test-result" class:success={testStatus === 'success'} class:error={testStatus === 'error'}>
				{#if testStatus === 'success'}
					<CheckCircle size={14} />
				{:else}
					<AlertCircle size={14} />
				{/if}
				<span>{testMessage}</span>
			</div>
		{/if}

		<div class="form-actions">
			<button class="btn btn-outline" on:click={handleTest} disabled={testStatus === 'testing' || !canTest()}>
				{testStatus === 'testing' ? 'Testing...' : 'Test Connection'}
			</button>
			<button class="btn btn-primary" on:click={handleSave} disabled={!canSave()}>
				<Save size={14} />
				Save
			</button>
		</div>

		<hr class="divider" />

		<button class="btn btn-danger" on:click={handleClear}>
			<Trash2 size={14} />
			Clear All Settings
		</button>
	</div>

	{#if appVersion}
		<div class="settings-version">v{appVersion}</div>
	{/if}
</div>

<style>
	.settings-container {
		display: flex;
		flex-direction: column;
		height: 100%;
	}

	.settings-header {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 12px;
		border-bottom: 1px solid var(--border);
		background: var(--bg-secondary);
	}

	.back-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		background: none;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		color: var(--text-secondary);
	}

	.back-btn:hover {
		background: var(--bg-hover);
		color: var(--text-primary);
	}

	.header-title {
		font-size: 14px;
		font-weight: 600;
	}

	.settings-form {
		padding: 16px;
		overflow-y: auto;
		flex: 1;
	}

	.form-group {
		margin-bottom: 16px;
	}

	.readonly-note {
		padding: 8px 0;
	}

	label {
		display: block;
		font-size: 12px;
		font-weight: 500;
		margin-bottom: 4px;
		color: var(--text-secondary);
	}

	input,
	select {
		width: 100%;
		padding: 8px 10px;
		border: 1px solid var(--border);
		border-radius: 6px;
		background: var(--bg-primary);
		color: var(--text-primary);
		font-size: 13px;
		outline: none;
		box-sizing: border-box;
	}

	input:focus,
	select:focus {
		border-color: var(--accent);
		box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.15);
	}

	.form-hint {
		display: block;
		font-size: 11px;
		color: var(--text-muted);
		margin-top: 4px;
	}

	.test-result {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 10px;
		border-radius: 6px;
		font-size: 12px;
		margin-bottom: 12px;
	}

	.test-result.success {
		background: #f0fdf4;
		color: #16a34a;
	}

	.test-result.error {
		background: #fef2f2;
		color: #dc2626;
	}

	@media (prefers-color-scheme: dark) {
		.test-result.success {
			background: #052e16;
			color: #4ade80;
		}
		.test-result.error {
			background: #451a1a;
			color: #f87171;
		}
	}

	.form-actions {
		display: flex;
		gap: 8px;
		margin-bottom: 16px;
	}

	.btn {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px;
		border-radius: 6px;
		font-size: 13px;
		font-weight: 500;
		cursor: pointer;
		border: none;
		transition: all 0.15s;
	}

	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn-primary {
		background: var(--accent);
		color: white;
	}

	.btn-primary:hover:not(:disabled) {
		background: var(--accent-hover);
	}

	.btn-outline {
		background: transparent;
		border: 1px solid var(--border);
		color: var(--text-primary);
	}

	.btn-outline:hover:not(:disabled) {
		background: var(--bg-hover);
	}

	.btn-danger {
		background: transparent;
		border: 1px solid #fecaca;
		color: #dc2626;
		width: 100%;
		justify-content: center;
	}

	.btn-danger:hover {
		background: #fef2f2;
	}

	@media (prefers-color-scheme: dark) {
		.btn-danger {
			border-color: #7f1d1d;
			color: #f87171;
		}
		.btn-danger:hover {
			background: #451a1a;
		}
	}

	.divider {
		border: none;
		border-top: 1px solid var(--border);
		margin: 16px 0;
	}

	.settings-version {
		padding: 12px 16px 16px;
		font-size: 11px;
		color: var(--text-muted);
	}
</style>
