<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';

	export let logins: string[];
	export let anchorEl: HTMLElement;
	export let onChoose: (login: string) => void;
	export let onClose: () => void;
	export let returnFocusEl: HTMLElement | undefined = undefined;

	let menuEl: HTMLDivElement | undefined;
	let activeIndex = 0;
	let closing = false;

	function closeMenu(returnFocus = false) {
		if (closing) return;
		closing = true;
		onClose();
		if (returnFocus) {
			returnFocusEl?.focus();
		}
	}

	function chooseLogin(login: string) {
		if (closing) return;
		closing = true;
		onChoose(login);
	}

	function positionMenu() {
		if (!menuEl || !anchorEl) return;

		const margin = 6;
		const anchorRect = anchorEl.getBoundingClientRect();
		const menuRect = menuEl.getBoundingClientRect();
		const viewportWidth = window.innerWidth;
		const viewportHeight = window.innerHeight;

		const left = Math.max(
			margin,
			Math.min(anchorRect.right - menuRect.width, viewportWidth - menuRect.width - margin)
		);
		const belowTop = anchorRect.bottom - 1;
		const aboveTop = anchorRect.top - menuRect.height + 1;
		const top =
			belowTop + menuRect.height + margin <= viewportHeight
				? belowTop
				: Math.max(margin, aboveTop);

		menuEl.style.left = `${left}px`;
		menuEl.style.top = `${top}px`;
	}

	function handleDocumentPointerDown(ev: PointerEvent) {
		const target = ev.target as Node | null;
		if (target && (menuEl?.contains(target) || anchorEl.contains(target))) return;
		closeMenu();
	}

	function handleKeydown(ev: KeyboardEvent) {
		if (ev.key === 'Escape') {
			ev.preventDefault();
			closeMenu(true);
			return;
		}

		if (ev.key === 'ArrowDown') {
			ev.preventDefault();
			activeIndex = (activeIndex + 1) % logins.length;
			return;
		}

		if (ev.key === 'ArrowUp') {
			ev.preventDefault();
			activeIndex = (activeIndex - 1 + logins.length) % logins.length;
			return;
		}

		if (ev.key === 'Enter') {
			ev.preventDefault();
			chooseLogin(logins[activeIndex]);
		}
	}

	function handleResize() {
		closeMenu();
	}

	function handleScroll() {
		closeMenu();
	}

	onMount(async () => {
		if (!menuEl) return;

		document.body.appendChild(menuEl);
		await tick();
		positionMenu();
		menuEl.focus();

		document.addEventListener('pointerdown', handleDocumentPointerDown);
		document.addEventListener('scroll', handleScroll, true);
		window.addEventListener('resize', handleResize);
	});

	onDestroy(() => {
		document.removeEventListener('pointerdown', handleDocumentPointerDown);
		document.removeEventListener('scroll', handleScroll, true);
		window.removeEventListener('resize', handleResize);
		menuEl?.remove();
	});
</script>

<div
	bind:this={menuEl}
	class="ssh-login-menu"
	role="listbox"
	tabindex="0"
	aria-label="Choose SSH login"
	on:keydown={handleKeydown}
>
	{#each logins as login, index (login)}
		<button
			type="button"
			class="ssh-login-option"
			class:ssh-login-option--active={index === activeIndex}
			role="option"
			aria-selected={index === activeIndex}
			on:mouseenter={() => (activeIndex = index)}
			on:click={() => chooseLogin(login)}
		>
			{login}
		</button>
	{/each}
</div>

<style>
	.ssh-login-menu {
		position: fixed;
		left: 0;
		top: 0;
		min-width: 132px;
		max-width: min(260px, calc(100vw - 12px));
		background: var(--bg-secondary);
		border: 1px solid var(--border);
		border-radius: 6px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
		display: flex;
		flex-direction: column;
		z-index: 100;
		overflow: hidden;
		outline: none;
	}

	.ssh-login-option {
		display: block;
		width: 100%;
		border: none;
		background: transparent;
		color: var(--text-primary);
		cursor: pointer;
		font: inherit;
		font-size: 12px;
		font-weight: 500;
		line-height: 1.2;
		padding: 8px 12px;
		text-align: left;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
	}

	.ssh-login-option:hover,
	.ssh-login-option--active {
		background: #16a34a;
		color: white;
	}

	.ssh-login-option:focus {
		outline: none;
	}
</style>
