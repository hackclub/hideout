<script lang="ts">
	import { enhance } from '$app/forms';
	import Countdown from '#lib/ui/Countdown.svelte';
	import Flash from '#lib/ui/Flash.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const raid = $derived(data.raidRound ?? data.round);
	const phase = $derived(raid?.phase ?? 'upcoming');
	const offset = $derived(new Date(data.now).getTime() - Date.now());
</script>

<svelte:head><title>Break · Hideout</title></svelte:head>

<Flash {form} />

{#if phase === 'scoring' && data.raidRound}
	<p class="intro">
		Break week is over. You have <Countdown to={data.raidRound.scoringEndsAt} {offset} /> left to
		ship fixes and get PRs merged.{#if data.globalsOpen}
			Global targets are open for the new round.{/if}
	</p>
{:else}
	<p class="intro">
		Global targets are open during build too, and in break week you get 3 projects to break. Find a
		bug, fix it in a fork, and open a PR. Then deploy your fork and ship your fixes to earn acorns.
	</p>
{/if}

{#if data.peersOpenAt}
	<section class="card">
		<h2>Assigned projects open in break week</h2>
		<p class="muted">
			Break week starts in <Countdown to={data.peersOpenAt} {offset} />.
			{#if data.shipped}
				You shipped this round, so you'll get 3 projects to break when it starts.
			{:else}
				Only people who ship a project this round get assigned targets.
				<a href="/projects">Ship yours</a> before then to join in.
			{/if}
		</p>
	</section>
{/if}

{#if data.targets.length}
	<ul class="grid targets" aria-label="Your targets">
		{#each data.targets as t (t.id)}
			<li>
				<a class="card target" href="/break/targets/{t.id}">
					<span class="cover">
						{#if t.screenshot}<img src={t.screenshot} alt="" loading="lazy" />{/if}
					</span>
					<span class="body">
						<b>{t.name}</b>
						<span class="meta">{t.global ? 'Global target' : `by ${t.owner}`}</span>
						<span class="desc">{t.description}</span>
						<span class="chip {t.status.tone}">{t.status.text}</span>
						{#if t.rejected}<span class="chip bad">Project rejected</span>{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
	<p class="muted rules">
		Up to {data.config.maxPairPrsPerRound} fixes per target. Only new PRs count (opened in break
		week for assigned projects, or since the round started for global targets). Builders have
		{data.config.responseHours}h to reply. <a href="/rules">How it works</a>
	</p>
{/if}

{#if data.globalsOpen}
	<section class="card globals">
		<h2>Global targets</h2>
		<p class="muted">
			Any Hack Club repo that isn't archived, or any public repo with {data.config.globalMinStars}+
			stars.{data.config.globalPointsCap
				? ` Fixes here earn 0.8x points, up to ${data.config.globalPointsCap} points a round.`
				: ''}
		</p>
		<form method="POST" action="?/pick" use:enhance class="pick">
			<input
				name="repoUrl"
				type="url"
				required
				placeholder="https://github.com/hackclub/hideout"
				aria-label="Repo link"
			/>
			<button class="btn">Break into this</button>
		</form>
	</section>
{:else if data.targets.length === 0 && !data.peersOpenAt}
	<section class="card">
		<h2>No assigned targets</h2>
		<p class="muted">Assigned projects only go to people who shipped a project this round.</p>
	</section>
{/if}

<style>
	h2 {
		font-size: var(--fs-4);
		margin: 0 0 var(--s-2);
	}
	.targets {
		padding: 0;
		margin: 0;
		list-style: none;
	}
	.target {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: var(--s-3);
	}
	.body {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding: var(--s-4) var(--s-1) var(--s-1);
	}
	b {
		font: 700 var(--fs-3) / 1.2 var(--font-display);
	}
	.desc {
		margin: var(--s-2) 0 var(--s-4);
		font-size: var(--fs-1);
		color: var(--muted);
	}
	.chip {
		margin-top: auto;
	}
	.pick {
		display: flex;
		gap: var(--s-2);
	}
	.pick input {
		flex: 1;
		min-width: 0;
	}
	.rules + .globals {
		margin-top: var(--s-7);
	}
	.globals > p {
		margin: 0 0 var(--s-4);
	}
	.rules {
		margin: var(--s-6) 0 0;
		font-size: var(--fs-1);
	}
</style>
