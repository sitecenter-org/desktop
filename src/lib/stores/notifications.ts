import { writable, derived, get } from 'svelte/store';
import { sendNotification } from '@tauri-apps/plugin-notification';
import type { SiteCenterClient } from '$lib/api/client';
import type { NotificationForUser } from '$lib/api/types';

export const notifications = writable<NotificationForUser[]>([]);
export const unreadCount = derived(notifications, ($n) => $n.filter((n) => !n.viewed).length);

const knownIds = new Set<string>();
let seeded = false;
let pollTimer: ReturnType<typeof setInterval> | null = null;

async function fetchOnce(client: SiteCenterClient): Promise<void> {
	try {
		const items = await client.getNotifications();
		const newUnread: NotificationForUser[] = [];
		for (const item of items) {
			if (!knownIds.has(item.uuid)) {
				knownIds.add(item.uuid);
				if (seeded && !item.viewed) {
					newUnread.push(item);
				}
			}
		}
		seeded = true;
		notifications.set(items);
		for (const item of newUnread) {
			sendNotification({
				title: item.notification.title ?? 'SiteCenter',
				body: item.notification.info ?? ''
			});
		}
	} catch (e) {
		console.error('Notification poll failed:', e);
	}
}

export function startNotificationPolling(client: SiteCenterClient): void {
	if (pollTimer) return;
	void fetchOnce(client);
	pollTimer = setInterval(() => void fetchOnce(client), 30_000);
}

export function stopNotificationPolling(): void {
	if (pollTimer) {
		clearInterval(pollTimer);
		pollTimer = null;
	}
	seeded = false;
	knownIds.clear();
	notifications.set([]);
}

export async function markRead(client: SiteCenterClient, ids: string[]): Promise<void> {
	await client.markNotificationsRead(ids);
	notifications.update((ns) => ns.map((n) => (ids.includes(n.uuid) ? { ...n, viewed: true } : n)));
}

export async function markAllRead(client: SiteCenterClient): Promise<void> {
	const unread = get(notifications)
		.filter((n) => !n.viewed)
		.map((n) => n.uuid);
	if (unread.length) await markRead(client, unread);
}
