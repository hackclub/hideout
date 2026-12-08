<script lang="ts">
	import { enhance } from '$app/forms';
	import { bugStamp } from '#lib/game/labels.js';
	import type { PageData } from './$types';

	let {
		a,
		prs,
		htProjects,
		htDown,
		kairosProjects,
		kairos
	}: {
		a: PageData['t']['a'];
		prs: PageData['t']['fixes'];
		htProjects: PageData['htProjects'];
		htDown: boolean;
		kairosProjects: PageData['kairosProjects'];
		kairos: PageData['kairos'];
	} = $props();

	let busy = $state(false);
	const keepScreenshot = $derived(Boolean(a.forkScreenshotUrl));
</script>

<div class="head">
	<h2>Ship your fixes</h2>
	{#if a.hoursStatus === 'approved'}<span class="chip ok">{a.approvedHours}h approved</span>{/if}
	{#if a.hoursStatus === 'pending'}<span class="chip info">
			{a.claimedHours}h waiting for review
		</span>{/if}
	{#if a.hoursStatus === 'rejected'}<span class="chip bad">Not approved</span>{/if}
</div>

{#if a.hoursStatus === 'rejected' && a.hoursNote}
	<p class="note">Reviewer: {a.hoursNote}</p>
{/if}

{#if a.hoursStatus === 'approved'}
	<p class="links">
		{#if a.forkDemoUrl}<a class="btn small ghost" href={a.forkDemoUrl}>Your demo</a>{/if}
		{#if a.forkUrl}<a class="btn small ghost" href={a.forkUrl}>Your fork</a>{/if}
	</p>
{:else if prs.length === 0}
	<p class="muted">
		Send at least one fix PR first, then deploy your fork and ship it here to earn acorns.
	</p>
{:else}
	<p class="muted">
		Deploy your fork with your fixes so anyone can try it, then ship it below.
	</p>
	<form
		method="POST"
		action="?/ship"
		enctype="multipart/form-data"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update({ reset: false });
				busy = false;
			};
		}}
	>
		<input type="hidden" name="assignmentId" value={a.id} />
		<div class="field">
			<label for="fork">
				Your fork <span class="hint">Forked from this repo on your GitHub</span>
			</label>
			<input
				id="fork"
				name="forkUrl"
				type="url"
				required
				value={a.forkUrl ?? ''}
				placeholder="https://github.com/you/project"
			/>
		</div>
		<div class="field">
			<label for="demo">
				Demo link <span class="hint">Where people can try your fixes :)</span>
			</label>
			<input
				id="demo"
				name="demoUrl"
				type="url"
				required
				value={a.forkDemoUrl ?? ''}
				placeholder="https://..."
			/>
		</div>
		<div class="field">
			<label for="shot">
				Screenshot
				<span class="hint">
					{keepScreenshot
						? 'Leave blank to keep the current one'
						: 'Show your fixed version (PNG, JPEG, or WebP, under 5MB)'}
				</span>
			</label>
			<input
				id="shot"
				name="screenshot"
				type="file"
				accept="image/png,image/jpeg,image/webp"
				required={!keepScreenshot}
			/>
		</div>
		<div class="field">
			<span class="label">Fix PRs included</span>
			<ul class="prs">
				{#each prs as f (f.id)}
					<li>
						<a href={f.prUrl}>#{f.prNumber} {f.prTitle}</a>
						<span class="muted">{bugStamp[f.status].text}</span>
					</li>
				{/each}
			</ul>
		</div>
		<div class="field">
			<label for="ht">
				Hackatime project <span class="hint">Use a separate folder for each target</span>
			</label>
			<select id="ht" name="project" required>
				<option value="">Pick one</option>
				{#each htProjects as p (p.name)}
					<option value={p.name} selected={a.hackatimeProject === p.name}>
						{p.name} ({(p.seconds / 3600).toFixed(1)}h)
					</option>
				{/each}
			</select>
			{#if htDown}
				<span class="hint">Hackatime didn't answer. Try refreshing in a minute.</span>
			{/if}
		</div>
		{#if kairos === 'none'}
			<p class="note">
				You need Kairos to ship. Set it up at <a
					href="https://kairos.hackclub.com"
					target="_blank"
					rel="noopener"
				>
					kairos.hackclub.com
				</a>, then come back and pick your project.
			</p>
		{:else if kairos !== 'off'}
			<div class="field">
				<label for="kairos">Kairos project</label>
				<select id="kairos" name="kairosProject" required>
					<option value="">Pick one</option>
					{#each kairosProjects as p (p.name)}
						<option value={p.name} selected={a.kairosProject === p.name}>
							{p.name} ({(p.seconds / 3600).toFixed(1)}h)
						</option>
					{/each}
				</select>
				{#if kairos === 'down'}
					<span class="hint">Kairos didn't answer. Try refreshing in a minute.</span>
				{:else if !kairosProjects.length}
					<span class="muted">No Kairos time yet. Make sure Kairos is running.</span>
				{/if}
			</div>
		{/if}
		<div class="field">
			<label for="tried">What did you fix?</label>
			<textarea id="tried" name="note" rows="2" required>{a.note ?? ''}</textarea>
		</div>
		<button class="btn small" disabled={busy}>
			{busy ? 'Shipping…' : a.hoursStatus === 'none' ? 'Ship fixes' : 'Ship again'}
		</button>
	</form>
{/if}

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		margin-bottom: var(--s-4);
	}
	h2 {
		margin: 0;
		font-size: var(--fs-4);
	}
	.note,
	.muted {
		margin: 0 0 var(--s-4);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
	}
	.label {
		display: block;
		font-weight: 600;
	}
	.prs {
		margin: var(--s-1) 0 0;
		padding-left: var(--s-5);
	}
	.prs .muted {
		margin: 0;
		font-size: var(--fs-1);
	}
	button {
		margin-top: var(--s-5);
	}
</style>
