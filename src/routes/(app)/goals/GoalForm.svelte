<script lang="ts">
	import { enhance } from '$app/forms';
	import { Tween } from 'svelte/motion';
	import Acorn from '#lib/ui/Acorn.svelte';
	import Trail from './Trail.svelte';
	import { day } from '#lib/game/labels.js';
	import { etDay } from '#lib/game/time.js';
	import {
		GOAL_MIN_HOURS,
		GOAL_MIN_STAKE,
		GOAL_TIERS,
		goalDays,
		goalDeadline,
		goalMultiplier,
		goalTiers,
		lastGoalDay,
		maxStake
	} from '#lib/game/goals.js';

	let {
		projects,
		now,
		roundEnds,
		acorns
	}: {
		projects: { id: number; name: string }[];
		now: Date | string;
		roundEnds: Date | string;
		acorns: number;
	} = $props();

	const MAX_PACE = 6;

	const today = $derived(etDay(now));
	const hoursLeft = (d: string) =>
		Math.floor((goalDeadline(d).getTime() - new Date(now).getTime()) / 36e5);
	const days = $derived(
		Array.from({ length: Math.max(0, goalDays(today, lastGoalDay(roundEnds))) }, (_, i) =>
			new Date(Date.parse(today) + i * 864e5).toISOString().slice(0, 10)
		).filter((d) => hoursLeft(d) >= GOAL_MIN_HOURS)
	);

	let dayIndex = $state(3);
	let pace = $state(3);
	let wanted = $state(10);

	const index = $derived(Math.min(dayIndex, days.length - 1));
	const by = $derived(days[index] ?? today);
	const span = $derived(goalDays(today, by));
	const tiers = $derived(goalTiers(span).toReversed());
	const min = $derived(Math.max(GOAL_MIN_HOURS, tiers[0].perDay * span));
	const max = $derived(Math.max(min, Math.min(MAX_PACE * span, hoursLeft(by))));
	const hours = $derived(Math.min(max, Math.max(min, Math.round(pace * span))));
	const multiplier = $derived(goalMultiplier(hours, span) ?? 1);
	const cap = $derived(Math.floor(Math.min(maxStake(hours), acorns)));
	const stake = $derived(Math.min(cap, wanted));
	const back = $derived(Math.round(stake * multiplier * 100) / 100);

	const part = (v: number, lo: number, hi: number) => (hi > lo ? (v - lo) / (hi - lo) : 0);
	const zones = $derived(
		min === max
			? [{ ...tiers.find((t) => t.multiplier === multiplier)!, start: 0, end: 1 }]
			: tiers
					.map((t, i) => {
						const next = tiers[i + 1] ? tiers[i + 1].perDay * span : Infinity;
						return {
							...t,
							start: part(Math.max(min, t.perDay * span), min, max),
							end: part(Math.max(min, Math.min(max, next)), min, max)
						};
					})
					.filter((z) => z.start === 1 || (z.start < 1 && z.end > z.start))
	);

	const marks = $derived(
		GOAL_TIERS.flatMap((t) => {
			const i = days.findIndex((d) => goalDays(today, d) >= t.minDays);
			return t.minDays > 1 && i >= 0
				? [{ at: part(i, 0, days.length - 1), label: `${t.multiplier}x` }]
				: [];
		})
	);

	let slider = $state<HTMLInputElement>();
	function pick(e: PointerEvent) {
		const box = slider!.getBoundingClientRect();
		const at = (e.clientX - box.left - 22) / (box.width - 44);
		dayIndex = Math.round(Math.min(1, Math.max(0, at)) * (days.length - 1));
	}

	const spot = (part: number) => `calc(40px + (100% - 80px) * ${part})`;

	const quick = { duration: 250 };
	const shownHours = Tween.of(() => hours, quick);
	const shownBack = Tween.of(() => back, quick);
	const roll = (t: { current: number; target: number }) =>
		Math.abs(t.current - t.target) < 0.05 ? t.target : Math.round(t.current);
	const dayName = (d: string) => (d === today ? 'Today' : day(`${d}T17:00:00Z`));
</script>

<form method="POST" action="?/set" use:enhance>
	<input type="hidden" name="by" value={by} />

	<Trail
		at={part(index, 0, days.length - 1)}
		label={dayName(by)}
		{stake}
		stops={days.length}
		{marks}
	>
		<input
			bind:this={slider}
			class="days"
			type="range"
			min="0"
			max={days.length - 1}
			value={index}
			oninput={(e) => (dayIndex = Number(e.currentTarget.value))}
			aria-label="Ship by the end of"
			aria-valuetext={dayName(by)}
		/>
		<div
			class="road"
			role="presentation"
			onpointerdown={(e) => {
				e.currentTarget.setPointerCapture(e.pointerId);
				if (e.pointerType === 'mouse') pick(e);
			}}
			onpointermove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
			onpointerup={pick}
		></div>
	</Trail>
	<p class="hint drag">Pick the day you'll ship by.</p>

	<div class="body">
		<div class="controls">
			<fieldset>
				<legend>Project</legend>
				<div class="projects">
					{#each projects as p, i (p.id)}
						<label>
							<input type="radio" name="project" value={p.id} checked={i === 0} />{p.name}
						</label>
					{/each}
				</div>
			</fieldset>

			<div class="slide">
				<label for="hours">New hours</label>
				<div class="bar" style="--p: {part(hours, min, max)}">
					<span class="fill"></span>
					{#each zones.slice(1) as z (z.multiplier)}
						<i class="tick" style:left={spot(z.start)}></i>
					{/each}
					<input
						id="hours"
						name="hours"
						type="range"
						{min}
						{max}
						value={hours}
						oninput={(e) => (pace = Number(e.currentTarget.value) / span)}
						aria-valuetext="{hours} hours, {multiplier}x"
					/>
					<output class="knob" for="hours">{roll(shownHours)}h</output>
				</div>
				<div class="zones" aria-hidden="true">
					{#each zones as z, i (z.multiplier)}
						<span
							class:on={z.multiplier === multiplier}
							class:edge={z.start === z.end && zones.length > 1}
							style:left={i ? spot(z.start) : 0}
							style:right={i < zones.length - 1 ? `calc(100% - ${spot(z.end)})` : 0}
						>
							<b>{z.multiplier}x</b>
							{z.perDay}h a day
						</span>
					{/each}
				</div>
			</div>

			<div class="slide">
				<label for="stake">Stake</label>
				<div class="bar" style="--p: {part(stake, GOAL_MIN_STAKE, cap)}">
					<span class="fill"></span>
					<input
						id="stake"
						name="stake"
						type="range"
						min={GOAL_MIN_STAKE}
						max={cap}
						value={stake}
						oninput={(e) => (wanted = Number(e.currentTarget.value))}
						aria-valuetext="{stake} acorns"
					/>
					<output class="knob" for="stake"><Acorn size={20} title="" />{stake}</output>
				</div>
			</div>
		</div>

		<div class="deal">
			<p class="sum"><Acorn size={26} title="" /> {stake} <span>→</span> {roll(shownBack)}</p>
			<button class="btn">Stake {stake} acorns</button>
			<p class="hint">Only hours tracked after setting the goal count.</p>
		</div>
	</div>
</form>

<style>
	input[type='range'] {
		appearance: none;
		position: absolute;
		margin: 0;
		opacity: 0;
		cursor: grab;
	}
	input[type='range']:active {
		cursor: grabbing;
	}
	input[type='range']::-webkit-slider-thumb {
		appearance: none;
		width: var(--thumb);
		height: 60px;
	}
	input[type='range']::-moz-range-thumb {
		width: var(--thumb);
		height: 60px;
		border: 0;
	}
	.days {
		--thumb: 44px;
		left: calc(var(--from) - 22px);
		bottom: 0;
		width: calc(100% - var(--from) - var(--right) + 44px);
		height: 190px;
		pointer-events: none;
	}
	.road {
		position: absolute;
		inset: 0;
		cursor: pointer;
		touch-action: pan-y;
	}
	.road:active {
		cursor: grabbing;
	}
	.days:focus-visible ~ :global(.flag .cloth) {
		outline: 3px solid var(--focus);
		outline-offset: 3px;
	}
	.drag {
		margin: var(--s-2) 0 0;
	}
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 280px;
		gap: var(--s-6);
		margin-top: var(--s-5);
	}
	.controls {
		display: grid;
		align-content: start;
		gap: var(--s-5);
	}
	.body p {
		margin: 0;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend,
	.slide label {
		padding: 0;
		font: 700 var(--fs-3) / 1.2 var(--font-display);
	}
	.projects {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.projects label {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 var(--s-4);
		font-weight: 600;
		background: var(--well);
		border-radius: var(--r-round);
		cursor: pointer;
		transition: transform 0.12s;
	}
	.projects label:hover {
		transform: translateY(-2px);
	}
	.projects label:has(:checked) {
		color: var(--on-wood);
		background: var(--wood-grain), #dcab84;
	}
	.projects label:has(:focus-visible),
	.bar:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 3px;
	}
	.projects input {
		position: absolute;
		opacity: 0;
	}
	.slide label {
		display: block;
		margin-bottom: var(--s-2);
	}
	.bar {
		--thumb: 80px;
		position: relative;
		height: 40px;
		border-radius: var(--r-round);
	}
	.bar::before,
	.fill {
		content: '';
		position: absolute;
		inset: 13px 0;
		background: var(--well);
		border-radius: var(--r-round);
	}
	.fill {
		right: auto;
		width: calc(var(--thumb) / 2 + (100% - var(--thumb)) * var(--p));
		background: var(--wood-grain), #dcab84;
	}
	.bar input {
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.knob {
		position: absolute;
		top: 0;
		left: calc((100% - var(--thumb)) * var(--p));
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 3px;
		width: var(--thumb);
		height: 100%;
		font: 800 var(--fs-3) / 1 var(--font-display);
		font-variant-numeric: tabular-nums;
		color: #fff;
		background: url('/goals/sign.webp') 0 0 / 100% 100%;
		pointer-events: none;
	}
	.fill,
	.knob {
		transition: 0.12s ease-out;
		transition-property: left, width;
	}
	.tick {
		position: absolute;
		top: 8px;
		bottom: 8px;
		width: 3px;
		translate: -50%;
		background: var(--on-band);
		border-radius: 2px;
	}
	.zones {
		position: relative;
		height: 48px;
		margin-top: var(--s-1);
	}
	.zones span {
		position: absolute;
		inset-block: 0;
		display: grid;
		place-content: center;
		margin-inline: 2px;
		font-size: var(--fs-1);
		line-height: 1.3;
		text-align: center;
		white-space: nowrap;
		color: var(--muted);
		border-radius: var(--r-1);
		transition:
			background 0.2s,
			color 0.2s;
	}
	.zones .edge {
		left: auto !important;
		padding-inline: var(--s-2);
	}
	.zones b {
		font: 800 var(--fs-2) / 1.2 var(--font-display);
	}
	.zones .on {
		color: var(--on-wood);
		background: var(--wood-grain), #dcab84;
	}
	.deal {
		display: grid;
		align-self: start;
		gap: var(--s-3);
		padding: var(--s-5);
		background: var(--well);
		border-radius: var(--r-1);
	}
	.sum {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font: 800 var(--fs-5) / 1.1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}
	.sum span {
		color: var(--muted);
	}
	@media (max-width: 1000px) {
		.body {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--s-5);
		}
	}
	@media (max-width: 700px) {
		.deal {
			padding: var(--s-4);
		}
		.projects label {
			padding: 0 var(--s-3);
			font-size: 14px;
		}
	}
</style>
