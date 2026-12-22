<script lang="ts">
	import type { Snippet } from 'svelte';
	import Acorn from '#lib/ui/Acorn.svelte';

	let {
		at = 1,
		label,
		stake,
		progress = null,
		stops = 11,
		marks = [],
		children
	}: {
		at?: number;
		label: string;
		stake: number;
		progress?: number | null;
		stops?: number;
		marks?: { at: number; label: string }[];
		children?: Snippet;
	} = $props();

	const pile = $derived(Math.min(5, Math.ceil(stake / 20)));
</script>

<div class="trail" style="--at: {at}; --done: {progress ?? 0}">
	<div class="path"></div>
	{#if progress}<div class="path walked"></div>{/if}
	{#if stops > 1}
		<div class="stops">
			{#each { length: stops }, i (i)}
				<i class:on={i / (stops - 1) <= (progress ?? at) + 0.001}></i>
			{/each}
		</div>
	{/if}
	{#each marks as m (m.label)}
		{#if m.at !== at}
			<span class="mark" style="--at: {m.at}" aria-hidden="true">{m.label}</span>
		{/if}
	{/each}
	{@render children?.()}
	<div class="flag" aria-hidden="true">
		<span class="cloth">{label}</span>
		<span class="pile">
			{#each { length: pile }, i (i)}<i><Acorn size={28} title="" /></i>{/each}
		</span>
	</div>
</div>

<style>
	.trail {
		--from: 36px;
		--right: 116px;
		position: relative;
		height: 232px;
		overflow: hidden;
		background:
			url('/textures/grass.webp') 0 100% / auto 150px repeat-x,
			url('/textures/sky.webp') 30% 20% / 900px auto,
			var(--sky);
		border-radius: var(--r-1);
	}
	.path {
		position: absolute;
		inset: auto 0 10px;
		height: 42px;
		background: url('/goals/path.webp') 0 50% / auto 100% repeat-x;
	}
	.stops {
		position: absolute;
		left: var(--from);
		right: var(--right);
		bottom: 28px;
		height: 6px;
		display: flex;
		justify-content: space-between;
		margin: 0 -3px;
	}
	.stops i {
		width: 6px;
		height: 6px;
		background: var(--band);
		border-radius: 50%;
		opacity: 0.45;
	}
	.stops .on {
		background: var(--on-band);
		opacity: 1;
	}
	.mark {
		position: absolute;
		left: calc(var(--from) + (100% - var(--from) - var(--right)) * var(--at));
		bottom: 62px;
		padding: 2px var(--s-3);
		font: 800 var(--fs-2) / 1.3 var(--font-display);
		color: #fff;
		background: url('/goals/sign.webp') 0 0 / 100% 100%;
		translate: -50%;
	}
	.mark::after {
		content: '';
		position: absolute;
		top: 100%;
		left: calc(50% - 2px);
		width: 4px;
		height: 18px;
		background: var(--band);
	}
	.walked {
		right: auto;
		width: calc(var(--from) + (100% - var(--from) - var(--right)) * var(--done) + 12px);
		filter: brightness(0.84);
		mask-image: linear-gradient(to left, transparent, #000 24px);
		animation: grow 0.9s ease-out;
	}
	.flag::after {
		content: '';
		position: absolute;
		bottom: -10px;
		left: -14px;
		z-index: -1;
		width: 92px;
		height: 12px;
		background: var(--on-wood);
		border-radius: 50%;
		opacity: 0.36;
	}
	.flag {
		position: absolute;
		isolation: isolate;
		left: calc(var(--from) + (100% - var(--from) - var(--right)) * var(--at));
		bottom: 26px;
		width: 0;
		height: 176px;
		transition: left 0.15s ease-out;
		pointer-events: none;
	}
	.flag::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: -8px;
		left: 0;
		aspect-ratio: 62 / 280;
		translate: -50%;
		background: url('/goals/post.webp') 0 0 / 100% 100%;
	}
	.cloth {
		position: absolute;
		top: 12px;
		left: 0;
		min-width: 148px;
		padding: var(--s-3) var(--s-5);
		font: 800 var(--fs-3) / 1.2 var(--font-display);
		color: #fff;
		white-space: nowrap;
		text-align: center;
		background: url('/goals/sign.webp') 0 0 / 100% 100%;
		transform: translateX(calc(var(--at) * -100%));
	}
	.pile i {
		position: absolute;
		bottom: -8px;
		left: 10px;
		line-height: 1;
		animation: drop 0.35s cubic-bezier(0.3, 1.6, 0.6, 1) backwards;
	}
	.pile i:nth-child(1) {
		rotate: -14deg;
	}
	.pile i:nth-child(2) {
		left: 32px;
		rotate: 10deg;
	}
	.pile i:nth-child(3) {
		bottom: 11px;
		left: 21px;
		rotate: -4deg;
	}
	.pile i:nth-child(4) {
		left: 54px;
		rotate: 20deg;
	}
	.pile i:nth-child(5) {
		bottom: 10px;
		left: 43px;
		rotate: 12deg;
	}
	@keyframes grow {
		from {
			width: 0;
		}
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-40px);
		}
	}
	@media (max-width: 700px) {
		.trail {
			--from: 24px;
			--right: 76px;
			height: 190px;
		}
		.flag {
			height: 140px;
		}
		.cloth {
			min-width: 116px;
			padding: var(--s-2) var(--s-4);
			font-size: var(--fs-2);
		}
		.flag::after {
			width: 62px;
		}
		.pile {
			position: absolute;
			bottom: 0;
			left: 0;
			scale: 0.7;
			transform-origin: 0 100%;
		}
		.stops i {
			width: 4px;
			height: 4px;
		}
	}
</style>
