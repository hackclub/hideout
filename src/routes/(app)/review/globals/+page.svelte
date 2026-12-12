<script lang="ts">
	import { enhance } from '$app/forms';
	import Stamp from '#lib/ui/Stamp.svelte';
	import FixCard from '#lib/ui/staff/FixCard.svelte';
	import StaffFlash from '#lib/ui/staff/StaffFlash.svelte';
	import { bugStamp, sevTone } from '#lib/game/labels.js';
	import { age, severities } from '#lib/ui/staff/format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Global fixes · Review desk</title></svelte:head>

<StaffFlash {form} />

<header class="page-head">
	<h1>Global fixes</h1>
	<p>
		Fixes on global targets. There's no builder to answer these, so you decide. Check the bug is
		real at the repo's current main and that it isn't the same bug as another fix below. It doesn't
		matter if the PR gets merged.
	</p>
</header>

{#if data.fixes.length === 0}
	<section class="card empty"><p class="muted">No global fixes waiting.</p></section>
{:else}
	<div class="cards">
		{#each data.fixes as d (d.bug.id)}
			<FixCard row={d} me={data.me.id} admin={data.me.role === 'admin'} staff={data.staffIds}>
				{#snippet tags()}
					<Stamp text={d.bug.severity} tone={sevTone[d.bug.severity]} />
					{#if d.onFork}<Stamp text="PR on their fork" tone="plain" />{/if}
				{/snippet}
				{#snippet facts()}
					<dt>Sent</dt>
					<dd>{age(d.bug.createdAt, data.now)} ago</dd>
					{#if d.fork.demoUrl}
						<dt>Their demo</dt>
						<dd><a href={d.fork.demoUrl} target="_blank" rel="noreferrer">{d.fork.demoUrl}</a></dd>
					{/if}
					{#if d.global.demoUrl}
						<dt>Original demo</dt>
						<dd>
							<a href={d.global.demoUrl} target="_blank" rel="noreferrer">{d.global.demoUrl}</a>
						</dd>
					{/if}
				{/snippet}
				<div>
					<span class="mini-label">Raccoon's note</span>
					{#if d.bug.note}<p class="quote">{d.bug.note}</p>{:else}<p class="muted small">
							No note.
						</p>{/if}
				</div>
				{#if d.others.length}
					<details>
						<summary>Other fixes on {d.global.name} this round ({d.others.length})</summary>
						<div class="table-scroll">
							<table class="table small">
								<tbody>
									{#each d.others as o (o.id)}
										<tr>
											<td>
												<a class="pr" href={o.prUrl} target="_blank" rel="noreferrer">
													{o.prTitle}
												</a>
											</td>
											<td>{o.raccoon}</td>
											<td class="nowrap">{age(o.createdAt, data.now)} ago</td>
											<td><Stamp text={o.severity} tone={sevTone[o.severity]} /></td>
											<td><Stamp {...bugStamp[o.status]} /></td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</details>
				{/if}
				{#snippet decide()}
					<form method="POST" action="?/review" use:enhance class="actions">
						<input type="hidden" name="bugId" value={d.bug.id} />
						<div class="row">
							<label for="sev-{d.bug.id}" class="inline">If it counts, the severity is</label>
							<select id="sev-{d.bug.id}" name="severity">
								{#each severities as s (s)}<option value={s} selected={s === d.bug.severity}>
										{s}
									</option>{/each}
							</select>
						</div>
						<div>
							<label for="note-{d.bug.id}">
								Reason <span class="hint">Needed if it doesn't count. The raccoon sees this.</span>
							</label>
							<textarea id="note-{d.bug.id}" name="note"></textarea>
						</div>
						<div class="btns">
							<button class="btn small leafy" name="outcome" value="accepted">It counts</button>
							<button class="btn small berry" name="outcome" value="invalid">Not a bug</button>
							<button class="btn small ghost" name="outcome" value="duplicate">Duplicate</button>
						</div>
					</form>
				{/snippet}
			</FixCard>
		{/each}
	</div>
{/if}

<style>
	details {
		margin-top: var(--s-4);
	}
	select {
		width: auto;
	}
</style>
