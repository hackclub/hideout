<script lang="ts">
	import { rules } from '#lib/content/copy.js';
	const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '-');
</script>

<svelte:head><title>How it works · Hideout</title></svelte:head>

<div class="narrow page">
	<header class="page-head">
		<h1>How it works</h1>
		<p>{rules.intro}</p>
	</header>

	<article class="card">
		{#each rules.sections as s (s.title)}
			<section id={slug(s.title)}>
				<h2>{s.title}</h2>
				<ul>
					{#each s.items as item (item)}<li>{item}</li>{/each}
				</ul>
			</section>
		{/each}

		<section id="example">
			<h2>An example round</h2>
			<div class="example">
				<p>
					Say a round has 100 people and 1,600 approved hours. At 5 acorns an hour, the bonus pool
					is 8,000 acorns. Everyone earns 2,000 points total, so each point is worth 4 acorns.
				</p>
				<p>
					Obay logs 10 hours building and 6 hours breaking. At 15 acorns an hour, that's 240 base
					acorns. Two of his fixes get merged, a major (15) and a minor (5). His Tier 2 project had
					one minor bug, and he merged the fix himself (20 - 1 = 19). That's 39 points, or 156 bonus
					acorns.
				</p>
				<p><strong>His round: 396 acorns ($99 in the shop) for 16 hours.</strong></p>
			</div>
		</section>
	</article>
</div>

<style>
	.page {
		padding: var(--s-5) 0 calc(var(--s-8) * 2);
	}
	section {
		padding-top: var(--s-5);
		border-top: 1px solid var(--line);
		scroll-margin-top: var(--s-4);
	}
	section:first-child {
		padding-top: 0;
		border-top: 0;
	}
	section + section {
		margin-top: var(--s-5);
	}
	h2 {
		font-size: var(--fs-4);
	}
	ul {
		margin: 0;
		padding-left: var(--s-5);
		display: grid;
		gap: var(--s-2);
	}
	.example p:last-child {
		margin: 0;
	}
</style>
