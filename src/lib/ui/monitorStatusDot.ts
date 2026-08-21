import type { StatusDot, TreeNode } from '$lib/api/types';

/** Share of children that must be green (exclusive of 100%) to show aggregate orange. */
const GROUP_ORANGE_MIN_GREEN_RATIO = 0.7;

/**
 * Maps API `monitorStatus` strings to a small UI dot (aligned with web `getMonitorStatusColor` in siteUtils.js,
 * extended with orange for warning-like and unknown non-terminal states).
 */
export function monitorStatusToDot(status: string | undefined | null): StatusDot {
	const raw = status?.trim();
	if (!raw) return 'gray';

	const s = raw.toLowerCase();

	if (s.includes('ok')) return 'green';
	if (s.includes('error') || s.includes('fail')) return 'red';
	if (s.includes('inactive') || s.includes('disabled') || s.includes('unknown')) return 'gray';
	if (
		s.includes('warn') ||
		s.includes('pending') ||
		s.includes('timeout') ||
		s.includes('degraded') ||
		s.includes('moderate') ||
		s.includes('slow')
	) {
		return 'orange';
	}

	// Other non-empty values: visible but not assumed healthy (vs blank = gray)
	return 'orange';
}

function leafIsMonitoringGray(c: TreeNode): boolean {
	return !c.statusDot || c.statusDot === 'gray';
}

function dotIsGray(d: StatusDot | undefined): boolean {
	return !d || d === 'gray';
}

/**
 * Same rules as site/server group rows: all gray → gray; else ignore gray for ratio;
 * green if all monitored are green; orange if ≥70% monitored are green; else red.
 */
export function aggregateStatusDotsFromValues(dots: StatusDot[]): StatusDot | null {
	if (dots.length === 0) return null;
	if (dots.every(dotIsGray)) return 'gray';

	const monitored = dots.filter((d) => !dotIsGray(d));
	const green = monitored.filter((d) => d === 'green').length;
	if (green === monitored.length) return 'green';
	if (green / monitored.length >= GROUP_ORANGE_MIN_GREEN_RATIO) return 'orange';
	return 'red';
}

/**
 * Aggregate status for a Sites / Servers group row from leaf `statusDot` values.
 */
export function aggregateGroupStatusDot(children: TreeNode[]): StatusDot | null {
	const leaves = children.filter((c) => c.type === 'site' || c.type === 'server');
	if (leaves.length === 0) return null;
	const dots = leaves.map((c) => c.statusDot ?? 'gray');
	return aggregateStatusDotsFromValues(dots);
}

/**
 * Workspace dot from each child group’s aggregate only (sites-group / servers-group),
 * not from individual sites/servers.
 */
export function aggregateWorkspaceStatusDot(children: TreeNode[]): StatusDot | null {
	const groupDots: StatusDot[] = [];
	for (const c of children) {
		if (c.type !== 'sites-group' && c.type !== 'servers-group') continue;
		const d = aggregateGroupStatusDot(c.children);
		if (d != null) groupDots.push(d);
	}
	return aggregateStatusDotsFromValues(groupDots);
}

/** Tooltip for workspace aggregate (per-group aggregate color). */
export function aggregateWorkspaceStatusTooltip(children: TreeNode[]): string {
	const parts: string[] = [];
	for (const c of children) {
		if (c.type !== 'sites-group' && c.type !== 'servers-group') continue;
		const d = aggregateGroupStatusDot(c.children);
		if (d == null) continue;
		parts.push(`${c.label}: ${d}`);
	}
	return parts.join(' · ');
}

/** Tooltip line for group aggregate (matches {@link aggregateGroupStatusDot} rules). */
export function aggregateGroupStatusTooltip(children: TreeNode[]): string {
	const leaves = children.filter((c) => c.type === 'site' || c.type === 'server');
	if (leaves.length === 0) return '';

	const gray = leaves.filter(leafIsMonitoringGray).length;
	const monitored = leaves.filter((c) => !leafIsMonitoringGray(c));
	if (monitored.length === 0) return 'No monitored status (all unknown)';

	const green = monitored.filter((c) => c.statusDot === 'green').length;
	const parts = [`${green} of ${monitored.length} monitored OK`];
	if (gray > 0) parts.push(`${gray} unknown`);
	return parts.join(', ');
}
