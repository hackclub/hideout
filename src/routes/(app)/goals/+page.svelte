<script lang="ts">
	import { enhance } from '$app/forms';
	import Acorn from '#lib/ui/Acorn.svelte';
	import Countdown from '#lib/ui/Countdown.svelte';
	import Flash from '#lib/ui/Flash.svelte';
	import Stamp from '#lib/ui/Stamp.svelte';
	import GoalForm from './GoalForm.svelte';
	import Trail from './Trail.svelte';
	import { day, goalStamp } from '#lib/game/labels.js';
	import { GOAL_MIN_STAKE } from '#lib/game/goals.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const offset = $derived(new Date(data.now).getTime() - Date.now());
	const building = $derived(data.round?.phase === 'build');
	const open = $derived(data.goals.find((g) => g.status === 'open'));
	const waiting = $derived(data.goals.filter((g) => g.status === 'shipped'));
	const past = $derived(data.goals.filter((g) => !['open', 'shipped'].includes(g.status)));

	let dropping = $state(false);

	const payout = (g: { stake: number; multiplier: number }) =>
		Math.round(g.stake * g.multiplier * 100) / 100;
	const lastDay = (deadline: Date | string) => day(new Date(new Date(deadline).getTime() - 1));
</script>

<svelte:head><title>Goals · Hideout</title></svelte:head>

<header class="page-head">
	<h1>Goals</h1>
	<p>
		Stake acorns on shipping a project on time. Hit your goal to get them back with a bonus. Miss it
		and they're gone.
	</p>
</header>

<Flash {form} />

{#if open}
	<div class="rail">
		<article class="card hung wide">
			<Trail
				label={lastDay(open.deadline)}
				stake={open.stake}
				progress={Math.min(1, (open.tracked ?? 0) / open.hours)}
			/>
			<div class="head">
				<h2><a href="/projects/{open.projectId}">{open.project}</a></h2>
				<span class="chip warn"><Countdown to={open.deadline} {offset} /> left</span>
			</div>
			<div class="facts">
				<p>
					<b>{open.tracked === null ? '?' : Math.round(open.tracked * 10) / 10}h</b> of {open.hours}h
				</p>
				<p><b><Acorn size={26} title="" /> {open.stake}</b> staked</p>
				<p><b><Acorn size={26} title="" /> {payout(open)}</b> if you hit it</p>
			</div>
			{#if !open.linked}
				<p class="meta">
					Pick your Hackatime project on the <a href="/projects/{open.projectId}">project page</a> and
					save to see your progress.
				</p>
			{/if}
			{#if dropping}
				<form method="POST" action="?/drop" use:enhance class="row">
					<input type="hidden" name="id" value={open.id} />
					<button class="btn small berry">Lose {open.stake} acorns</button>
					<button type="button" class="btn small ghost" onclick={() => (dropping = false)}>
						Keep going
					</button>
				</form>
			{:else}
				<button type="button" class="btn small ghost" onclick={() => (dropping = true)}>
					Drop goal
				</button>
			{/if}
		</article>
	</div>
{:else}
	<div class="rail">
		<section class="card hung wide">
			{#if !building || !data.round}
				<p>You can set goals during the build round.</p>
			{:else if !data.projects.length}
				<p>You need a project you haven't shipped yet. <a href="/projects">Start one</a>.</p>
			{:else if data.wallet.acorns < GOAL_MIN_STAKE}
				<p>
					You need at least {GOAL_MIN_STAKE} acorns. Ship a <a href="/projects">project</a> with the Quick
					Stash quest to get some fast.
				</p>
			{:else}
				<GoalForm
					projects={data.projects}
					now={data.now}
					roundEnds={data.round.breakStartsAt}
					acorns={data.wallet.acorns}
				/>
			{/if}
		</section>
	</div>
{/if}

{#if waiting.length}
	<h2 class="sub">In review</h2>
	<ul class="rail small">
		{#each waiting as g (g.id)}
			<li class="card hung">
				<h3><a href="/projects/{g.projectId}">{g.project}</a></h3>
				<p class="sum">
					<Acorn size={26} title="" />
					{g.stake} <span>→</span>
					{payout(g)}
				</p>
				<p class="meta">Shipped on time. You'll get your acorns when it's approved.</p>
			</li>
		{/each}
	</ul>
{/if}

{#if past.length}
	<section class="card past">
		<h2>Past goals</h2>
		<ul class="list">
			{#each past as g (g.id)}
				<li>
					<span>
						<b>{g.project}</b>
						<span class="meta">{g.hours}h by {lastDay(g.deadline)}</span>
					</span>
					<span class="end">
						<b>{g.status === 'won' ? `+${g.bonus}` : `-${g.stake}`}</b>
						<Stamp {...goalStamp[g.status]} />
					</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.sub {
		margin: var(--s-7) 0 var(--s-4);
		font-size: var(--fs-4);
	}
	.rail {
		--string: 30px;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
		gap: calc(var(--string) + var(--s-4)) var(--s-5);
		margin: 0;
		padding: calc(18px + var(--string)) 0 0;
		list-style: none;
		position: relative;
	}
	.small {
		display: flex;
		flex-wrap: wrap;
		width: fit-content;
		max-width: 100%;
		padding-inline: var(--s-4);
	}
	.small > li {
		width: 280px;
	}
	.rail::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 18px;
		background: var(--wood-grain), #dcab84;
		border-radius: 6px;
		box-shadow: 0 3px 0 #5c341e;
	}
	.hung {
		transform-origin: 50% calc(var(--string) * -1);
		animation: swing 1.6s ease-out;
	}
	.hung::before {
		content: '';
		position: absolute;
		top: calc(-14px - var(--string));
		left: 40px;
		right: 40px;
		height: calc(var(--string) + 8px);
		border: solid var(--on-wood);
		border-width: 0 4px;
	}
	.wide {
		--sway: 0.5deg;
		grid-column: 1 / -1;
	}
	.hung h2,
	.hung h3,
	.hung p {
		margin: 0;
	}
	.hung a {
		color: inherit;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		margin-top: var(--s-5);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3) var(--s-7);
		margin: var(--s-4) 0 var(--s-5);
	}
	.facts b,
	.sum {
		font: 800 var(--fs-5) / 1.2 var(--font-display);
	}
	.sum span {
		color: var(--muted);
	}
	.hung .sum {
		margin: var(--s-2) 0;
	}
	.hung .meta + .btn,
	.hung .meta + form {
		margin-top: var(--s-4);
	}
	.past {
		margin-top: var(--s-7);
	}
	.past h2 {
		margin: 0;
		font-size: var(--fs-4);
	}
	.list .meta {
		display: block;
	}
	.end {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin-left: auto;
	}
	@keyframes swing {
		0% {
			rotate: calc(var(--sway, 3deg) * -1);
		}
		30% {
			rotate: calc(var(--sway, 3deg) * 0.7);
		}
		60% {
			rotate: calc(var(--sway, 3deg) * -0.35);
		}
		100% {
			rotate: 0deg;
		}
	}
</style>
