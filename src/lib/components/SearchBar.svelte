<script lang="ts">
	import { get } from 'svelte/store';
	import { searchQuery } from '$lib/stores/connections';
	import { settings } from '$lib/stores/settings';
	import { scheduleTreeUiSave } from '$lib/stores/treeUiPersistence';
	import { Search, X } from 'lucide-svelte';

	function persistSearch() {
		const acc = get(settings).accountCode;
		if (acc.trim()) scheduleTreeUiSave(acc, { searchQuery: get(searchQuery) });
	}

	function clear() {
		$searchQuery = '';
		persistSearch();
	}
</script>

<div class="search-bar">
	<Search size={16} class="search-icon" />
	<input
		type="text"
		placeholder="Search sites and servers..."
		bind:value={$searchQuery}
		on:input={persistSearch}
		class="search-input"
	/>
	{#if $searchQuery}
		<button class="clear-btn" on:click={clear} aria-label="Clear search">
			<X size={14} />
		</button>
	{/if}
</div>

<style>
	.search-bar {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 12px;
		background: var(--bg-secondary);
		border-bottom: 1px solid var(--border);
		position: sticky;
		top: 0;
		z-index: 10;
	}

	.search-bar :global(.search-icon) {
		color: var(--text-muted);
		flex-shrink: 0;
	}

	.search-input {
		flex: 1;
		background: none;
		border: none;
		outline: none;
		color: var(--text-primary);
		font-size: 13px;
	}

	.search-input::placeholder {
		color: var(--text-muted);
	}

	.clear-btn {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		padding: 2px;
		display: flex;
		align-items: center;
		border-radius: 3px;
	}

	.clear-btn:hover {
		color: var(--text-primary);
		background: var(--bg-hover);
	}
</style>
