<script lang="ts">
	import { enhance } from '$app/forms';
	import Stamp from '#lib/ui/Stamp.svelte';
	import StaffFlash from '#lib/ui/staff/StaffFlash.svelte';
	import { hrs, et } from '#lib/ui/staff/format.js';
	import PageHead from '../_components/PageHead.svelte';
	import Panel from '../_components/Panel.svelte';
	import Stats from '../_components/Stats.svelte';
	import Table from '../_components/Table.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const tone = { waiting: 'warn', queued: 'info', sent: 'ok', error: 'bad' } as const;
	const tally = $derived({
		waiting: data.rows.filter((r) => r.o.state === 'waiting').length,
		queued: data.rows.filter((r) => r.o.state === 'queued').length,
		sent: data.rows.filter((r) => r.o.state === 'sent').length,
		error: data.rows.filter((r) => r.o.state === 'error').length
	});
</script>

<StaffFlash {form} />

<PageHead title="Airtable">
	Every approved ship, and every approved set of break-week fixes, lands here waiting. Nothing goes
	to Airtable until you send it. The timer sends queued ones every minute and failures stay here.
	Open a row to check and edit every field before it goes.
	{#snippet actions()}
		{#if tally.waiting}
			<form method="POST" action="?/queue" use:enhance>
				<button class="btn small">Send all {tally.waiting} waiting</button>
			</form>
		{/if}
		{#if tally.error}
			<form method="POST" action="?/retry" use:enhance>
				<button class="btn small">Retry all {tally.error} failed</button>
			</form>
		{/if}
		<form method="POST" action="?/send" use:enhance>
			<button class="btn small ghost" disabled={!tally.queued}>Send queued now</button>
		</form>
	{/snippet}
</PageHead>

{#if data.rows.length === 0}
	<Panel>
		<p class="muted">Nothing yet. Ships and fixes show up here once they're approved.</p>
	</Panel>
{:else}
	<Panel>
		<Stats
			items={[
				{ label: 'Waiting', value: tally.waiting },
				{ label: 'Queued', value: tally.queued },
				{ label: 'Sent', value: tally.sent },
				{ label: 'Failed', value: tally.error, tone: tally.error ? 'bad' : undefined }
			]}
		/>
		<Table small>
			<thead>
				<tr>
					<th>#</th><th>Project</th><th>Maker</th><th class="n">Hours</th><th>State</th><th>
						Check
					</th><th>Sent</th><th></th>
				</tr>
			</thead>
			<tbody>
				{#each data.rows as r (r.o.id)}
					<tr>
						<td>{r.o.id}</td>
						<td>
							{#if r.fix}<span class="muted">Fixes for</span>{/if}
							{#if r.ship && r.project}
								<a href="/review/ships/{r.ship.id}">{r.project.name}</a>
							{:else if r.global}
								<a href={r.global.repoUrl}>{r.global.name}</a> <span class="muted">(global)</span>
							{/if}
							<span class="muted">R{r.round.number}</span>
						</td>
						<td><a href="/admin/users/{r.user.id}">{r.user.name}</a></td>
						<td class="n">
							{hrs(r.check ? r.check.hours : r.fix ? r.fix.approvedHours : r.ship?.approvedHours)}
						</td>
						<td>
							<Stamp text={r.o.state} tone={tone[r.o.state as keyof typeof tone] ?? 'plain'} />
						</td>
						<td>
							<div class="checks">
								{#if r.o.error}<span class="tag bad" title={r.o.error}>Airtable said no</span>{/if}
								{#if r.o.state !== 'sent' && !r.check}
									<span class="tag bad">Ship or target is gone</span>
								{:else if r.check}
									{#if r.check.warnings}<span class="tag warn">
											{r.check.warnings} to check
										</span>{/if}
									{#if r.check.edited}<span class="tag info">{r.check.edited} edited</span>{/if}
									{#if !r.check.warnings && !r.check.edited && !r.o.error}
										<span class="tag ok">Looks good</span>
									{/if}
								{/if}
							</div>
						</td>
						<td class="nowrap">{r.o.sentAt ? et(r.o.sentAt).replace(' ET', '') : '-'}</td>
						<td>
							<div class="row-actions">
								{#if r.o.state !== 'sent'}
									<a class="btn small ghost" href="/admin/unified/{r.o.id}">Open</a>
								{/if}
								{#if r.o.state === 'waiting'}
									<form method="POST" action="?/queue" use:enhance>
										<input type="hidden" name="id" value={r.o.id} />
										<button class="btn small">Send</button>
									</form>
								{:else if r.o.state === 'error'}
									<form method="POST" action="?/retry" use:enhance>
										<input type="hidden" name="id" value={r.o.id} />
										<button class="btn small ghost">Retry</button>
									</form>
								{/if}
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</Table>
	</Panel>
{/if}

<style>
	.checks,
	.row-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
	}
</style>
