import type { Workspace, Site, Server, NotificationForUser, PagedResponse } from './types';
import type { TokenProvider } from './tokenProvider';

export class SiteCenterClient {
	private baseUrl: string;
	private accountCode: string;
	private getAccessToken: TokenProvider;

	constructor(baseUrl: string, accountCode: string, getAccessToken: TokenProvider) {
		this.baseUrl = baseUrl.replace(/\/$/, '');
		this.accountCode = accountCode;
		this.getAccessToken = getAccessToken;
	}

	private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
		const url = `${this.baseUrl}${path}`;
		const token = await this.getAccessToken();
		const headers: Record<string, string> = {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${token}`
		};

		const response = await fetch(url, {
			method,
			headers,
			body: body ? JSON.stringify(body) : undefined
		});

		if (!response.ok) {
			throw new Error(`API error: ${response.status} ${response.statusText}`);
		}

		return response.json();
	}

	async getWorkspaces(): Promise<Workspace[]> {
		return this.request<Workspace[]>(`/api/v1/acc/${this.accountCode}/ws/`);
	}

	async getSites(wsId: number): Promise<Site[]> {
		return this.request<Site[]>(`/api/v1/acc/${this.accountCode}/ws/${wsId}/sites`);
	}

	async getServers(wsId: number): Promise<Server[]> {
		return this.request<Server[]>(`/api/v1/acc/${this.accountCode}/ws/${wsId}/servers`);
	}

	private async requestVoid(path: string, method = 'PATCH'): Promise<void> {
		const url = `${this.baseUrl}${path}`;
		const token = await this.getAccessToken();
		const response = await fetch(url, {
			method,
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${token}`
			}
		});
		if (!response.ok) {
			throw new Error(`API error: ${response.status} ${response.statusText}`);
		}
	}

	async getNotifications(page = 0, size = 20): Promise<NotificationForUser[]> {
		const res = await this.request<PagedResponse<NotificationForUser>>(
			`/api/v1/acc/${this.accountCode}/notifications/?page=${page}&size=${size}`
		);
		return res.content ?? [];
	}

	async markNotificationsRead(ids: string[]): Promise<void> {
		const query = ids.map((id) => `id=${encodeURIComponent(id)}`).join('&');
		await this.requestVoid(
			`/api/v1/acc/${this.accountCode}/notifications/read?${query}`
		);
	}

	async testConnection(): Promise<boolean> {
		try {
			await this.getWorkspaces();
			return true;
		} catch {
			return false;
		}
	}
}
