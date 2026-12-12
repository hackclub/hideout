<script lang="ts">
	import type { Snippet } from 'svelte';
	import Who from './Who.svelte';
	import { prRef } from './format.js';

	type Person = { id: number; name: string; githubLogin: string | null };

	let {
		row,
		me,
		admin = false,
		staff,
		tags,
		facts,
		children,
		decide
	}: {
		row: {
			bug: { prUrl: string; prTitle: string };
			ship?: { id: number; tier: number | null };
			project?: { name: string };
			global?: { name: string; repoUrl: string };
			round: { number: number };
			raccoon: Person;
			builder?: Person;
		};
		me: number;
		admin?: boolean;
		staff: number[];
		tags?: Snippet;
		facts?: Snippet;
		children?: Snippet;
		decide: Snippet;
	} = $props();

	const party = $derived(row.raccoon.id === me || row.builder?.id === me);
	const stepAside = $derived(
		party && !admin && staff.some((id) => id !== row.raccoon.id && id !== row.builder?.id)
	);
</script>

<article class="card">
	<div class="card-top">
		<h3>
			<a class="pr" href={row.bug.prUrl} target="_blank" rel="noreferrer">{row.bug.prTitle}</a>
			<span class="ref mono muted">{prRef(row.bug.prUrl)}</span>
		</h3>
		{#if tags}<div class="row">{@render tags()}</div>{/if}
	</div>
	<dl class="facts">
		<dt>Project</dt>
		<dd>
			{#if row.ship && row.project}
				<a href="/review/ships/{row.ship.id}">{row.project.name}</a>
				<span class="muted small">
					round {row.round.number}{row.ship.tier ? ` · tier ${row.ship.tier}` : ''}
				</span>
			{:else if row.global}
				<a href={row.global.repoUrl} target="_blank" rel="noreferrer">{row.global.name}</a>
				<span class="muted small">round {row.round.number} · global target</span>
			{/if}
		</dd>
		<dt>Raccoon</dt>
		<dd><Who name={row.raccoon.name} github={row.raccoon.githubLogin} /></dd>
		{#if row.builder}
			<dt>Builder</dt>
			<dd><Who name={row.builder.name} github={row.builder.githubLogin} /></dd>
		{/if}
		{@render facts?.()}
	</dl>
	{@render children?.()}
	{#if stepAside}
		<p class="actions muted">You're on this one, so someone else on the team decides.</p>
	{:else}
		{#if party}
			<p class="muted small">
				{admin
					? "You're on this one, deciding as an admin."
					: "You're on this one, but nobody else on the team can decide it."}
			</p>
		{/if}
		{@render decide()}
	{/if}
</article>

<style>
	.row {
		--gap: var(--s-2);
	}
</style>
