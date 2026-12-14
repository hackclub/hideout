<script lang="ts">
	import Stamp from '#lib/ui/Stamp.svelte';
	import StaffFlash from '#lib/ui/staff/StaffFlash.svelte';
	import { et } from '#lib/ui/staff/format.js';
	import PageHead from '../../_components/PageHead.svelte';
	import Panel from '../../_components/Panel.svelte';
	import Record from './Record.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const tone = { waiting: 'warn', queued: 'info', sent: 'ok', error: 'bad' } as const;
	const name = $derived(data.project?.name ?? data.global?.name ?? `Row ${data.o.id}`);
</script>

<StaffFlash {form} />

<PageHead
	title={data.fix ? `Fixes for ${name}` : name}
	back={{ href: '/admin/unified', label: 'Airtable' }}
>
	Row #{data.o.id} · round {data.round.number} · by
	<a href="/admin/users/{data.user.id}">{data.user.name}</a>
	{#if data.ship}
		· <a href="/review/ships/{data.ship.id}">{data.fix ? 'Target review page' : 'Review page'}</a>
	{/if}
	{#snippet actions()}
		<Stamp text={data.o.state} tone={tone[data.o.state as keyof typeof tone] ?? 'plain'} />
	{/snippet}
</PageHead>

{#if data.o.error}
	<Panel title="Airtable said no">
		<p class="err">{data.o.error}</p>
	</Panel>
{/if}

{#if data.o.state === 'sent'}
	<Panel>
		<p class="muted">Sent {et(data.o.sentAt)}. Sent rows can't be edited here.</p>
	</Panel>
{:else if !data.preview}
	<Panel>
		<p class="muted">The ship or target for this row is gone, so it can't be sent.</p>
	</Panel>
{:else}
	{#key data.preview}
		<Record preview={data.preview} status={data.o.state} />
	{/key}
{/if}

<style>
	.err {
		margin: 0;
		color: var(--bad-ink);
		font-family: var(--font-mono);
		overflow-wrap: anywhere;
	}
</style>
