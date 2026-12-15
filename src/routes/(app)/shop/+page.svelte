<script lang="ts">
	import { page } from '$app/state';
	import Acorn from '#lib/ui/Acorn.svelte';
	import Countdown from '#lib/ui/Countdown.svelte';
	import GrantCard from '#lib/ui/GrantCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { acorns } from '#lib/game/labels.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const offset = $derived(new Date(data.now).getTime() - Date.now());

	type Item = (typeof data.items)[number];

	const groups = [
		{ key: 'quest', label: 'Quest rewards' },
		{ key: 'grant', label: 'Grants' },
		{ key: 'physical', label: 'Gear' },
		{ key: 'digital', label: 'Digital' }
	];
	const sorts = [
		{ key: 'category', label: 'Category' },
		{ key: 'low', label: 'Lowest price' },
		{ key: 'high', label: 'Highest price' }
	];

	const groupOf = (item: Item) => (item.questId !== null ? 'quest' : item.category);

	const present = $derived(groups.filter((g) => data.items.some((i) => groupOf(i) === g.key)));
	const cat = $derived.by(() => {
		const raw = page.url.searchParams.get('cat');
		return present.some((g) => g.key === raw) ? raw! : 'all';
	});
	const sort = $derived.by(() => {
		const raw = page.url.searchParams.get('sort');
		return sorts.some((s) => s.key === raw) ? raw! : 'category';
	});

	const afford = $derived(page.url.searchParams.get('afford') === '1');
	const canGet = (item: Item) =>
		item.unlocked && item.stock !== 0 && item.price <= data.wallet.acorns;

	const sections = $derived.by(() => {
		const list = data.items.filter(
			(i) => (cat === 'all' || groupOf(i) === cat) && (!afford || canGet(i))
		);
		if (sort === 'low') list.sort((a, b) => a.price - b.price);
		if (sort === 'high') list.sort((a, b) => b.price - a.price);
		if (sort !== 'category') return list.length ? [{ key: 'all', label: null, items: list }] : [];
		return present
			.map((g) => ({ ...g, items: list.filter((i) => groupOf(i) === g.key) }))
			.filter((s) => s.items.length > 0);
	});

	function query(next: { cat?: string; sort?: string; afford?: boolean }) {
		const c = next.cat ?? cat;
		const s = next.sort ?? sort;
		const a = next.afford ?? afford;
		const params = new URLSearchParams();
		if (c !== 'all') params.set('cat', c);
		if (s !== 'category') params.set('sort', s);
		if (a) params.set('afford', '1');
		const q = params.toString();
		return q ? `?${q}` : page.url.pathname;
	}
</script>

<svelte:head><title>Shop · Hideout</title></svelte:head>

<header class="page-head">
	<h1>Shop</h1>
	<p>
		Trade your acorns for grants and gear. <a href="/shop/orders">Your orders</a>
	</p>
</header>

<div class="controls">
	<nav class="tabs" aria-label="Filter by category">
		<a
			href={query({ cat: 'all' })}
			aria-current={cat === 'all' ? 'page' : undefined}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			All
		</a>
		{#each present as g (g.key)}
			<a
				href={query({ cat: g.key })}
				aria-current={cat === g.key ? 'page' : undefined}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				{g.label}
			</a>
		{/each}
	</nav>
	<div class="right">
		<nav class="tabs" aria-label="Filter by price">
			<a
				href={query({ afford: !afford })}
				aria-current={afford ? 'page' : undefined}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				{#if afford}<Icon name="check" size={16} />{/if}
				Can afford
			</a>
		</nav>
		<nav class="tabs" aria-label="Sort">
			<span class="label">Sort</span>
			{#each sorts as s (s.key)}
				<a
					href={query({ sort: s.key })}
					aria-current={sort === s.key ? 'page' : undefined}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					{s.label}
				</a>
			{/each}
		</nav>
	</div>
</div>

{#if sections.length === 0}
	<p class="muted">
		{#if afford}
			Nothing here fits your {acorns(data.wallet.acorns)} acorns yet.
		{:else}
			Nothing here yet.
		{/if}
	</p>
{/if}

{#each sections as section (section.key)}
	<section class="group">
		{#if section.label}
			<h2>{section.label} <span class="count">{section.items.length}</span></h2>
		{/if}
		<ul class="grid items">
			{#each section.items as item (item.id)}
				<li>{@render card(item)}</li>
			{/each}
		</ul>
	</section>
{/each}

{#snippet card(item: Item)}
	{@const short = item.price - data.wallet.acorns}
	<a class="card item" href="/shop/{item.id}">
		<span class="plate">
			{#if item.category === 'grant'}
				<GrantCard
					name={item.name}
					cents={item.valueCents}
					image={item.imageUrl}
					logos={item.logos}
				/>
			{:else if item.imageUrl}<img src={item.imageUrl} alt="" />{/if}
		</span>
		<div class="body">
			<h3>{item.name}</h3>
			<p class="blurb">{item.blurb}</p>
			{#if item.closesAt}
				<p class="ends">
					<span class="chip warn">Closes in <Countdown to={item.closesAt} {offset} /></span>
				</p>
			{/if}
			{#if item.quest}
				<p class="lock" class:open={item.unlocked}>
					<Icon name={item.unlocked ? 'check' : 'lock'} size={16} />
					<span>
						{#if item.unlocked}
							Unlocked
						{:else}
							Complete the <b>{item.quest.title}</b> quest to unlock this.
							{#if item.quest.description}
								<span class="muted">{item.quest.description}</span>
							{/if}
						{/if}
					</span>
				</p>
			{/if}
			<p class="foot">
				<span class="price"><Acorn size={18} /> {acorns(item.price)}</span>
				{#if !item.unlocked}
					<span class="chip warn">Locked</span>
				{:else if item.stock === 0}
					<span class="chip bad">Out of stock</span>
				{:else if short <= 0}
					<span class="chip ok">You can get this</span>
				{:else}
					<span class="need">{acorns(short)} more acorns</span>
				{/if}
			</p>
		</div>
	</a>
{/snippet}

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-bottom: var(--s-5);
	}
	.tabs {
		display: inline-flex;
		gap: var(--s-1);
		max-width: 100%;
		overflow-x: auto;
		padding: var(--s-1);
		background: color-mix(in srgb, var(--text) 8%, transparent);
		border-radius: var(--r-1);
	}
	.right {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		max-width: 100%;
	}
	.tabs a {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: var(--s-2) var(--s-4);
		border-radius: var(--r-1);
		font: 700 var(--fs-2) / 1.2 var(--font-display);
		color: var(--muted);
		text-decoration: none;
		white-space: nowrap;
	}
	.tabs a:hover {
		color: var(--text);
	}
	.tabs a[aria-current] {
		background: var(--band);
		color: var(--on-band);
	}
	.label {
		align-self: center;
		padding: 0 var(--s-2) 0 var(--s-3);
		font: 700 var(--fs-2) / 1.2 var(--font-display);
		color: var(--muted);
	}
	.group + .group {
		margin-top: var(--s-6);
	}
	.group h2 {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: 0 0 var(--s-4);
		font-size: var(--fs-4);
	}
	.count {
		font: 600 var(--fs-1) / 1 var(--font-body);
		color: var(--muted);
	}
	.items {
		--min: 240px;
		--gap: var(--s-5);
		list-style: none;
		padding: 0;
		margin: 0;
	}
	li:nth-child(3n + 2) {
		--c: var(--clay);
	}
	li:nth-child(3n) {
		--c: var(--blue);
	}
	li:nth-child(4n + 2) .plate {
		background-image: repeating-linear-gradient(135deg, var(--p) 0 6px, transparent 6px 18px);
		background-size: auto;
	}
	li:nth-child(4n + 3) .plate {
		background-image: conic-gradient(
			var(--p) 25%,
			transparent 0 50%,
			var(--p) 0 75%,
			transparent 0
		);
		background-size: 32px 32px;
	}
	li:nth-child(4n) .plate {
		background-image:
			linear-gradient(135deg, var(--p) 25%, transparent 25%),
			linear-gradient(225deg, var(--p) 25%, transparent 25%);
		background-size: 24px 24px;
	}
	.item {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: var(--s-3);
	}
	.body {
		flex: 1;
		display: flex;
		flex-direction: column;
		padding: var(--s-4) var(--s-2) var(--s-1);
	}
	h3 {
		margin: 0;
		font-size: var(--fs-3);
		font-weight: 800;
	}
	.blurb {
		margin: var(--s-1) 0 var(--s-4);
		font-size: var(--fs-1);
		color: var(--muted);
	}
	.ends {
		margin: 0 0 var(--s-4);
	}
	.lock {
		display: flex;
		gap: var(--s-2);
		margin: 0 0 var(--s-4);
		font-size: var(--fs-1);
	}
	.lock.open {
		color: var(--muted);
	}
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		margin: auto 0 0;
	}
	.price {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font: 800 var(--fs-3) / 1 var(--font-display);
	}
	.need {
		font-size: var(--fs-1);
		color: var(--muted);
	}
</style>
