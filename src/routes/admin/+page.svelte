<script lang="ts">
	import { formatDay } from '$lib/dates';
	import Avatar from '$lib/components/Avatar.svelte';
	import type { PageData } from './$types';
	import { goto, invalidate } from '$app/navigation';
	import { base } from '$app/paths';
	import { onMount } from 'svelte';
	import {
		getIsOnline,
		getPendingEntriesCount,
		initOfflineSupport,
		syncPendingEntries
	} from '$lib/stores/offlineQueue.svelte';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import { pushAchievementCelebrations, pushMilestoneCelebration } from '$lib/stores/celebrations.svelte';
	import { canonicalSportTag, findSport } from '$lib/sports';
	import { translateMetric } from '$lib/i18n';
	import { isCake, metricEmoji, sportFirst } from '$lib/metrics';
	import { localDateString, photoRequired } from '$lib/seasonRules';
	import { getRank } from '$lib/ranking';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import Tally from '$lib/components/Tally.svelte';
	import BecomeManager from './BecomeManager.svelte';
	import QuickLog, { type LogResult } from './QuickLog.svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';

	let { data }: { data: PageData } = $props();

	type Period = 'today' | 'week' | 'month' | 'all';
	type Person = PageData['people'][number];
	type Metric = PageData['metrics'][number];
	interface Entry {
		id: number;
		person_id: number;
		metric_id: number;
		person_name: string;
		person_emoji?: string | null;
		metric_name: string;
		entry_date: string;
		tags?: string | null;
		notes?: string | null;
	}
	/** Loaded after the first paint: the board itself does not need it */
	interface Extras {
		recentEntries: Entry[];
		todayEntries: Entry[];
		weeklyComparison: { person_id: number; metric_id: number; this_week: number; last_week: number }[];
		streaks: { person_id: number; metric_id: number; current_streak: number; longest_streak: number }[];
		goals: { person_id: number; metric_id: number; target: number; current: number }[];
	}

	const MILESTONES = [10, 25, 50, 75, 100, 150, 200, 250, 500, 1000];
	const PULL_THRESHOLD = 80;

	const t = $derived(getT());
	const locale = $derived(getLocale());
	const pending = $derived(getPendingEntriesCount());
	const online = $derived(getIsOnline());

	let extras = $state<Extras | null>(null);
	let serverReachable = $state(true);
	let logging = $state<{ person: Person; metric: Metric; recentSports: string[] } | null>(null);
	let toast = $state<{ text: string; undoId: number | null } | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	let openPersonId = $state<number | null>(null);
	let personEntries = $state<Record<number, Entry[] | 'failed'>>({});
	/** 'name' or the name of a metric */
	let order = $state('name');
	let pullStartY: number | null = null;
	let pullDistance = $state(0);
	let refreshing = $state(false);

	const metrics = $derived(sportFirst(data.metrics));
	const mainMetric = $derived(metrics[0] as Metric | undefined);

	const counts = $derived(new Map(data.stats.map((s) => [`${s.person_id}-${s.metric_id}`, s.count])));
	const countOf = (personId: number, metricId: number) => counts.get(`${personId}-${metricId}`) ?? 0;
	const find = <T extends { person_id: number; metric_id: number }>(list: T[] | undefined, personId: number, metricId: number) =>
		list?.find((x) => x.person_id === personId && x.metric_id === metricId);

	const rows = $derived.by(() => {
		const metric = metrics.find((m) => m.name === order);
		if (!metric) return data.people.map((person) => ({ person, rank: null }));
		const sorted = [...data.people].sort((a, b) => countOf(b.id, metric.id) - countOf(a.id, metric.id));
		return sorted.map((person, i) => ({ person, rank: getRank(i, sorted, (p) => countOf(p.id, metric.id)) }));
	});

	const subtitle = $derived.by(() => {
		if (!data.season) return undefined;
		if (!data.isCurrent) return L(`Zo eindigde ${data.season.year}.`, `How ${data.season.year} ended.`);
		if (!extras) return undefined;
		const n = extras.todayEntries.length;
		if (n === 0) return L('Vandaag is er nog niets gelogd.', 'Nothing logged today yet.');
		const names = [...new Set(extras.todayEntries.map((e) => e.person_name))];
		const list = new Intl.ListFormat(getDateLocale(), { type: 'conjunction' }).format(names);
		return n === 1
			? L(`Vandaag 1 log, van ${list}.`, `1 entry today, by ${list}.`)
			: L(`Vandaag ${n} logs, van ${list}.`, `${n} entries today, by ${list}.`);
	});

	const periods = $derived<{ id: Period; label: string }[]>([
		{ id: 'all', label: L('Hele seizoen', 'Whole season') },
		{ id: 'month', label: t.dashboard.thisMonth },
		{ id: 'week', label: t.dashboard.thisWeek },
		{ id: 'today', label: t.dashboard.today }
	]);

	const metricLabel = (m: { name: string; name_nl?: string | null }) => translateMetric(m.name, locale, m.name_nl);
	const days = (n: number) => `${n} ${n === 1 ? L('dag', 'day') : L('dagen', 'days')}`;
	const formatDate = (date: string) =>
		formatDay(new Date(`${date}T00:00:00`), getDateLocale(), { weekday: 'short', day: 'numeric', month: 'short' });

	function entryLabel(entry: Entry): string {
		const sport = entry.tags ? findSport(canonicalSportTag(entry.tags)) : undefined;
		if (sport) return `${sport.emoji} ${t.sports[sport.translationKey] ?? sport.englishLabel}`;
		const metric = data.metrics.find((m) => m.id === entry.metric_id) ?? { name: entry.metric_name };
		return `${metricEmoji(entry.metric_name)} ${metricLabel(metric)}`;
	}

	async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
		return fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
	}

	function sendTelemetry(source: string, durationMs: number, success: boolean) {
		const body = JSON.stringify({
			source,
			durationMs,
			success,
			period: data.selectedPeriod,
			online,
			pendingOfflineCount: pending,
			timestamp: new Date().toISOString()
		});
		navigator.sendBeacon?.(`${base}/api/telemetry/refresh`, new Blob([body], { type: 'application/json' }));
	}

	async function timed(source: string, work: () => Promise<void>): Promise<void> {
		const start = performance.now();
		try {
			await work();
			serverReachable = true;
			sendTelemetry(source, performance.now() - start, true);
		} catch {
			serverReachable = false;
			sendTelemetry(source, performance.now() - start, false);
		}
	}

	const loadExtras = (source: string) =>
		timed(source, async () => {
			if (!data.season) return;
			const res = await fetchWithTimeout(`${base}/api/dashboard/secondary`);
			// Logged out on another device: reloading shows the login screen
			if (res.status === 401) return location.reload();
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			extras = await res.json();
		});

	async function refresh(source: string) {
		personEntries = {};
		await timed(source, () => invalidate('app:dashboard'));
		await loadExtras('post-refresh-secondary');
		if (openPersonId !== null) void loadPersonEntries(openPersonId);
	}

	async function checkServer() {
		if (!online) return;
		const wasReachable = serverReachable;
		try {
			serverReachable = (await fetchWithTimeout(`${base}/health`, 5000)).ok;
		} catch {
			serverReachable = false;
		}
		if (serverReachable && !wasReachable) await refresh('server-recovered');
	}

	async function loadPersonEntries(personId: number): Promise<Entry[]> {
		const known = personEntries[personId];
		if (Array.isArray(known)) return known;
		try {
			const res = await fetchWithTimeout(`${base}/api/entries?personId=${personId}&limit=10`, 4000);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const entries: Entry[] = await res.json();
			personEntries[personId] = entries;
			return entries;
		} catch {
			personEntries[personId] = 'failed';
			return [];
		}
	}

	function toggle(personId: number) {
		openPersonId = openPersonId === personId ? null : personId;
		if (openPersonId !== null) void loadPersonEntries(personId);
	}

	async function startLog(person: Person, metric: Metric) {
		// This person's own sports come first. Wait for them briefly, so the buttons never move under a finger.
		const entries = await Promise.race([
			loadPersonEntries(person.id),
			new Promise<Entry[]>((resolve) => setTimeout(() => resolve([]), 500))
		]);
		logging ??= { person, metric, recentSports: entries.flatMap((e) => (e.tags ? [e.tags] : [])) };
	}

	function showToast(text: string, undoId: number | null = null) {
		clearTimeout(toastTimer);
		toast = { text, undoId };
		// Undo needs time to read and reach
		toastTimer = setTimeout(() => (toast = null), undoId === null ? 4000 : 10000);
	}

	function onLogged(result: LogResult) {
		if (!logging) return;
		const { person, metric } = logging;
		const what = metricLabel(metric).toLowerCase();
		if (result.offline) {
			showToast(L(`${person.name}: ${what} bewaard. Wordt verstuurd zodra je online bent.`, `${person.name}: ${what} saved. It is sent once you are online.`));
			return;
		}
		pushAchievementCelebrations(person.id, person.name, result.newAchievements);
		// The board can show just this week, so the milestone uses the season total
		const goal = find(extras?.goals, person.id, metric.id);
		const total = (data.selectedPeriod === 'all' ? countOf(person.id, metric.id) : (goal?.current ?? -1)) + 1;
		if (MILESTONES.includes(total)) pushMilestoneCelebration(person.id, what, total, person.name);
		showToast(L(`${person.name}: ${what} gelogd`, `${person.name}: ${what} logged`), result.id);
		void refresh('post-entry');
	}

	async function undo() {
		const id = toast?.undoId;
		if (!id) return;
		const res = await fetch(`${base}/api/entries`, {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ id })
		}).catch(() => null);
		if (!res?.ok) {
			showToast(L('Ongedaan maken is niet gelukt. Verwijder de log bij de persoon.', 'Undo failed. Delete the entry on the person’s page.'));
			return;
		}
		showToast(L('Log verwijderd', 'Entry deleted'));
		await refresh('undo-entry');
	}

	async function syncNow() {
		const { synced, failed } = await syncPendingEntries();
		if (synced > 0) {
			showToast(synced === 1 ? L('1 log verstuurd', '1 entry sent') : L(`${synced} logs verstuurd`, `${synced} entries sent`));
			await refresh('manual-sync');
		} else if (failed > 0) {
			showToast(L('Versturen is niet gelukt. Je logs blijven op dit apparaat bewaard.', 'Sending failed. Your entries stay saved on this device.'));
		}
	}

	function selectPeriod(period: string) {
		const url = new URL(location.href);
		if (period === 'all') url.searchParams.delete('period');
		else url.searchParams.set('period', period);
		void goto(url, { replaceState: true, noScroll: true, keepFocus: true });
	}

	// Keyboard: a person's number, then the first letter of what to log. L changes the order, R refreshes.
	let pickedPerson: { person: Person; at: number } | null = null;
	function onkeydown(e: KeyboardEvent) {
		if (logging || e.ctrlKey || e.metaKey || e.altKey) return;
		if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog')) return;
		const key = e.key.toLowerCase();
		if (pickedPerson && Date.now() - pickedPerson.at < 2000) {
			const metric = metrics.find((m) => m.name.toLowerCase().startsWith(key));
			const { person } = pickedPerson;
			pickedPerson = null;
			if (metric) {
				void startLog(person, metric);
				return;
			}
		}
		if (key >= '1' && key <= '9' && data.isCurrent) {
			const person = data.people[Number(key) - 1];
			if (person) pickedPerson = { person, at: Date.now() };
		} else if (key === 'l') {
			const orders = ['name', ...metrics.map((m) => m.name)];
			order = orders[(orders.indexOf(order) + 1) % orders.length];
		} else if (key === 'r') {
			void refresh('keyboard-refresh');
		}
	}

	function ontouchstart(e: TouchEvent) {
		pullStartY = scrollY <= 0 && !refreshing && !logging ? e.touches[0].clientY : null;
	}
	function ontouchmove(e: TouchEvent) {
		if (pullStartY !== null) pullDistance = Math.max(0, Math.min((e.touches[0].clientY - pullStartY) * 0.5, 120));
	}
	async function ontouchend() {
		const pulled = pullStartY !== null && pullDistance >= PULL_THRESHOLD;
		pullStartY = null;
		pullDistance = 0;
		if (!pulled) return;
		refreshing = true;
		await refresh('pull-to-refresh');
		refreshing = false;
	}

	onMount(() => {
		const stopOffline = initOfflineSupport();
		void loadExtras('secondary-hydration');
		const onSynced = () => void refresh('reconnect-auto');
		const onFocus = () => void checkServer();
		window.addEventListener('offline-sync-complete', onSynced);
		window.addEventListener('focus', onFocus);
		const timer = setInterval(checkServer, 10000);
		return () => {
			stopOffline?.();
			window.removeEventListener('offline-sync-complete', onSynced);
			window.removeEventListener('focus', onFocus);
			clearInterval(timer);
			clearTimeout(toastTimer);
		};
	});
</script>

<svelte:window {onkeydown} {ontouchstart} {ontouchmove} {ontouchend} />

{#if refreshing || pullDistance > 10}
	<p class="fixed top-3 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-surface px-4 py-2 font-semibold" role="status">
		{refreshing
			? L('Vernieuwen…', 'Refreshing…')
			: pullDistance >= PULL_THRESHOLD
				? L('Laat los om te vernieuwen', 'Release to refresh')
				: L('Trek verder om te vernieuwen', 'Pull further to refresh')}
	</p>
{/if}

<PageHeader title={L('Overzicht', 'Overview')} {subtitle} />

{#if data.me?.usesReserveKey}<BecomeManager />{/if}

{#if !data.season}
	<div class="card p-6">
		<h2 class="text-lg font-bold">{L('Er is nog geen seizoen', 'There is no season yet')}</h2>
		<p class="mt-1 text-gray-600">{L('Maak er een aan bij Seizoenen.', 'Create one under Seasons.')}</p>
	</div>
{:else}
	<div class="space-y-4">
		{#if !online || !serverReachable || pending > 0}
			<div class="card p-4 flex flex-wrap items-center gap-3" role="status">
				<p class="flex-1 min-w-48">
					{#if !online}
						<strong>{L('Je bent offline.', 'You are offline.')}</strong>
						{L('Loggen werkt gewoon, versturen gebeurt later.', 'You can still log. Entries are sent later.')}
					{:else if !serverReachable}
						<strong>{L('De server reageert niet.', 'The server does not respond.')}</strong>
						{L('We proberen het elke 10 seconden opnieuw.', 'Trying again every 10 seconds.')}
					{/if}
					{#if pending > 0}
						{pending === 1 ? L('1 log wacht op verzending.', '1 entry is waiting to be sent.') : L(`${pending} logs wachten op verzending.`, `${pending} entries are waiting to be sent.`)}
					{/if}
				</p>
				{#if online && pending > 0}
					<button type="button" onclick={syncNow} class="btn btn-solid btn-sm">{L('Nu versturen', 'Send now')}</button>
				{/if}
			</div>
		{/if}

		<div class="flex gap-3">
			{#if data.isCurrent}
				<label class="flex-1 min-w-0 text-sm font-medium text-gray-600">
					{L('Periode', 'Period')}
					<select class="field mt-1" value={data.selectedPeriod} onchange={(e) => selectPeriod(e.currentTarget.value)}>
						{#each periods as p}<option value={p.id}>{p.label}</option>{/each}
					</select>
				</label>
			{/if}
			<label class="flex-1 min-w-0 sm:max-w-xs text-sm font-medium text-gray-600">
				{L('Volgorde', 'Order')}
				<select class="field mt-1" bind:value={order}>
					<option value="name">{L('Op naam', 'By name')}</option>
					{#each metrics as m}<option value={m.name}>{L('Meeste', 'Most')} {metricLabel(m).toLowerCase()}</option>{/each}
				</select>
			</label>
		</div>

		<ul class="card divide-y divide-gray-200">
			{#each rows as { person, rank } (person.id)}
				{@const open = openPersonId === person.id}
				<li class="p-4">
					<div class="flex items-center gap-2">
						<button
							type="button"
							onclick={() => toggle(person.id)}
							aria-expanded={open}
							class="flex-1 min-w-0 min-h-11 flex items-center gap-2 text-left rounded-lg"
						>
							<span class="text-2xl"><Avatar name={person.name} emoji={person.emoji} /></span>
							<span class="text-lg font-bold truncate">{person.name}</span>
							{#if rank !== null}
								<span class="rounded px-1.5 text-sm font-bold {rank === 1 ? 'bg-gold text-gold-ink' : 'bg-gray-100 text-gray-700'}">
									{rank}<span class="sr-only">{L('e plaats', ' place')}</span>
								</span>
							{/if}
							<ChevronDown size={18} aria-hidden="true" class="shrink-0 text-gray-500 transition-transform {open ? 'rotate-180' : ''}" />
						</button>
						{#if data.isCurrent}
							{#each metrics as metric}
								<button
									type="button"
									onclick={() => startLog(person, metric)}
									aria-label={L(`${metricLabel(metric)} loggen voor ${person.name}`, `Log ${metricLabel(metric)} for ${person.name}`)}
									class="btn text-white px-3 gap-1 {isCake(metric.name) ? 'bg-cake' : 'btn-solid'}"
								>
									<Plus size={18} strokeWidth={3} aria-hidden="true" />
									<span class="text-lg leading-none" aria-hidden="true">{metricEmoji(metric.name, metric.emoji)}</span>
								</button>
							{/each}
						{/if}
					</div>

					<div class="mt-2 flex flex-wrap items-baseline gap-x-6 gap-y-1">
						{#each metrics as metric}
							{@const goal = data.selectedPeriod === 'all' ? find(extras?.goals, person.id, metric.id) : undefined}
							<p class="text-gray-600">
								<span class="score text-3xl {isCake(metric.name) ? 'text-berry-600' : 'text-brand-600'}">{countOf(person.id, metric.id)}</span>
								{metricLabel(metric).toLowerCase()}{#if goal}, {L('doel', 'goal')} {goal.target}{/if}
							</p>
						{/each}
					</div>
					{#if mainMetric && countOf(person.id, mainMetric.id) > 0}
						<Tally count={countOf(person.id, mainMetric.id)} size={15} class="mt-2 text-brand-500" />
					{/if}

					{#if open}
						{@const entries = personEntries[person.id]}
						<div class="mt-4 pt-4 border-t border-gray-200 space-y-4">
							{#if data.isCurrent && extras}
								<dl class="grid gap-3 sm:grid-cols-2">
									{#each metrics as metric}
										{@const week = find(extras.weeklyComparison, person.id, metric.id)}
										{@const streak = find(extras.streaks, person.id, metric.id)}
										<div>
											<dt class="font-semibold">{metricLabel(metric)}</dt>
											<dd class="text-gray-600">
												{L(`Deze week ${week?.this_week ?? 0}, vorige week ${week?.last_week ?? 0}.`, `${week?.this_week ?? 0} this week, ${week?.last_week ?? 0} last week.`)}
												{#if streak?.current_streak}
													{L(`Reeks van ${days(streak.current_streak)}, langste ${days(streak.longest_streak)}.`, `Streak of ${days(streak.current_streak)}, longest ${days(streak.longest_streak)}.`)}
												{/if}
											</dd>
										</div>
									{/each}
								</dl>
							{/if}
							{#if entries === undefined}
								<p class="text-gray-600" role="status">{L('Logs laden…', 'Loading entries…')}</p>
							{:else if entries === 'failed'}
								<p class="text-danger-700">{L('De logs konden niet laden. Klap de rij dicht en weer open.', 'The entries could not load. Close the row and open it again.')}</p>
							{:else if entries.length > 0}
								<div>
									<h3 class="font-semibold">{L('Laatste logs', 'Latest entries')}</h3>
									<ul class="mt-1">
										{#each entries.slice(0, 5) as entry (entry.id)}
											<li class="flex justify-between gap-3 py-1">
												<span class="min-w-0 truncate">{entryLabel(entry)}</span>
												<span class="shrink-0 text-gray-600">{formatDate(entry.entry_date)}</span>
											</li>
										{/each}
									</ul>
								</div>
							{/if}
							<a href="{base}/person/{person.id}" class="btn btn-quiet">{L(`Alles van ${person.name}`, `Everything about ${person.name}`)}</a>
						</div>
					{/if}
				</li>
			{/each}
		</ul>

		{#if extras && extras.recentEntries.length > 0}
			<section class="card p-4">
				<h2 class="text-lg font-bold">{L('Laatst ingevoerd', 'Latest activity')}</h2>
				<ul class="mt-2 divide-y divide-gray-200">
					{#each extras.recentEntries.slice(0, 8) as entry (entry.id)}
						<li class="py-2.5 flex items-baseline justify-between gap-3">
							<div class="min-w-0">
								<span class="font-semibold">{entry.person_name}</span>
								<span class="text-gray-700">{entryLabel(entry)}</span>
								{#if entry.notes}<p class="text-sm text-gray-600 truncate">{entry.notes}</p>{/if}
							</div>
							<span class="shrink-0 text-sm text-gray-600">{formatDate(entry.entry_date)}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<p class="hidden lg:block text-sm text-gray-600">
			{L(
				'Sneltoetsen: het nummer van een persoon en dan de S van sporting of de C van cakes om te loggen. L wisselt de volgorde, R ververst.',
				'Shortcuts: a person’s number, then S for sporting or C for cakes to log. L changes the order, R refreshes.'
			)}
		</p>
	</div>
{/if}

{#if logging}
	<QuickLog
		person={logging.person}
		metric={logging.metric}
		needsPhoto={!!data.season && photoRequired(data.season.year)}
		recentSports={logging.recentSports}
		onlogged={onLogged}
		onclose={() => (logging = null)}
	/>
{/if}

<div class="fixed inset-x-4 bottom-6 z-40 flex justify-center pointer-events-none" role="status">
	{#if toast}
		<div class="pointer-events-auto max-w-md flex items-center gap-3 rounded-lg bg-gray-900 text-surface pl-4 pr-2 py-2 min-h-13 font-medium">
			<span>{toast.text}</span>
			{#if toast.undoId !== null}
				<button type="button" onclick={undo} class="min-h-11 px-3 font-bold underline underline-offset-4">{L('Ongedaan maken', 'Undo')}</button>
			{/if}
		</div>
	{/if}
</div>
