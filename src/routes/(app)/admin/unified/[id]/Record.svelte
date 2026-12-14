<script lang="ts">
	import { enhance } from '$app/forms';
	import { keep } from '#lib/ui/staff/forms.js';
	import Panel from '../../_components/Panel.svelte';

	type Field = { key: string; original: string; value: string };
	let {
		preview,
		status
	}: { preview: { key: string; warnings: string[]; fields: Field[] }; status: string } = $props();

	const GROUPS = [
		{
			title: 'Player',
			keys: [
				'First Name',
				'Last Name',
				'Email',
				'Birthday',
				'GitHub Username',
				'Address (Line 1)',
				'Address (Line 2)',
				'City',
				'State / Province',
				'ZIP / Postal Code',
				'Country'
			]
		},
		{ title: 'Project', keys: ['Code URL', 'Playable URL', 'Description', 'Screenshot'] },
		{
			title: 'Hours',
			keys: [
				'Optional - Override Hours Spent',
				'Justification - Submitter Hackatime ID',
				'Justification - Hackatime Project Name(s) + Date Range(s)'
			]
		},
		{
			title: 'Justification',
			keys: [
				'Justification - Specific Technical Features',
				'Justification - Deflation Justification',
				'Justification - Additional Justification',
				'Optional - Override Duplicate Justification',
				'Optional - Override Age Justification'
			]
		}
	];
	const LONG = new Set([
		'Description',
		'Screenshot',
		'Justification - Hackatime Project Name(s) + Date Range(s)',
		...GROUPS[3].keys
	]);

	const label = (k: string) => k.replace(/^(Justification|Optional) - /, '');
	const lines = (v: string) => v.split('\n').filter((l) => l.trim());
	const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());
	const rows = (v: string) =>
		Math.min(
			18,
			Math.max(
				3,
				v.split('\n').reduce((n, l) => n + 1 + Math.floor(l.length / 90), 0)
			)
		);

	const groups = $derived.by(() => {
		const byKey = new Map(preview.fields.map((f) => [f.key, f]));
		const known = new Set(GROUPS.flatMap((g) => g.keys));
		const list = GROUPS.map((g) => ({
			title: g.title,
			fields: g.keys.map((k) => byKey.get(k)).filter((f): f is Field => !!f)
		}));
		const other = preview.fields.filter((f) => !known.has(f.key));
		if (other.length) list.push({ title: 'Other', fields: other });
		return list.filter((g) => g.fields.length);
	});

	const start = () => Object.fromEntries(preview.fields.map((f) => [f.key, f.value]));
	let values = $state<Record<string, string>>(start());
	let tab = $state<'preview' | 'edit'>('preview');

	const changed = $derived(preview.fields.filter((f) => values[f.key] !== f.value).length);
	const edited = (f: Field) => values[f.key].trim() !== f.original.trim();
</script>

{#if preview.warnings.length}
	<Panel title="Check these first">
		<ul class="warnings">
			{#each preview.warnings as w (w)}<li>{w}</li>{/each}
		</ul>
		<p class="hint">These come from Hideout's data, so editing a field here won't clear them.</p>
	</Panel>
{/if}

<div class="bar">
	<div class="tabs" role="tablist" aria-label="View">
		<button
			type="button"
			role="tab"
			aria-selected={tab === 'preview'}
			onclick={() => (tab = 'preview')}
		>
			Preview
		</button>
		<button type="button" role="tab" aria-selected={tab === 'edit'} onclick={() => (tab = 'edit')}>
			Edit
		</button>
	</div>
	{#if status === 'waiting' || status === 'error'}
		<form method="POST" action={status === 'error' ? '?/retry' : '?/queue'} use:enhance>
			<button class="btn small" disabled={changed > 0} title={changed ? 'Save first' : undefined}>
				{status === 'error' ? 'Retry sending' : 'Send to Airtable'}
			</button>
		</form>
	{:else if status === 'queued'}
		<span class="tag info">Queued, goes out on the next timer run</span>
	{/if}
</div>

<div class="view" hidden={tab !== 'preview'}>
	{#each groups as g (g.title)}
		<Panel title={g.title}>
			<dl class="grid">
				{#each g.fields as f (f.key)}
					{@const v = values[f.key]}
					<div class="item" class:wide={LONG.has(f.key)}>
						<dt title={f.key}>
							{label(f.key)}
							{#if values[f.key] !== f.value}<span class="tag warn">unsaved</span>
							{:else if edited(f)}<span class="tag info">edited</span>{/if}
						</dt>
						<dd>
							{#if !v.trim()}
								<span class="muted">Empty, not sent</span>
							{:else if f.key === 'Screenshot'}
								<div class="shots">
									{#each lines(v) as u (u)}<a href={u}><img src={u} alt="" /></a>{/each}
								</div>
							{:else if isUrl(v)}
								<a href={v.trim()}>{v.trim()}</a>
							{:else}
								<span class="text">{v}</span>
							{/if}
						</dd>
					</div>
				{/each}
			</dl>
		</Panel>
	{/each}
	<p class="hint key">Airtable key: <span class="mono">{preview.key}</span>. This can't change.</p>
</div>

<form
	id="unified-edit"
	class="view"
	method="POST"
	action="?/edit"
	use:enhance={keep}
	hidden={tab !== 'edit'}
>
	{#each groups as g (g.title)}
		<Panel title={g.title}>
			<div class="grid">
				{#each g.fields as f (f.key)}
					<div class="field item" class:wide={LONG.has(f.key)}>
						<div class="head">
							<label for="f-{f.key}" title={f.key}>{label(f.key)}</label>
							{#if edited(f)}
								<span class="tag info">edited</span>
								<button type="button" class="link" onclick={() => (values[f.key] = f.original)}>
									Undo
								</button>
							{/if}
						</div>
						{#if LONG.has(f.key)}
							<textarea
								id="f-{f.key}"
								name={f.key}
								rows={rows(values[f.key])}
								bind:value={values[f.key]}></textarea>
						{:else}
							<input
								id="f-{f.key}"
								type="text"
								name={f.key}
								inputmode={f.key === 'Optional - Override Hours Spent' ? 'decimal' : undefined}
								bind:value={values[f.key]}
							/>
						{/if}
						{#if f.key === 'Screenshot'}<span class="hint">One link per line.</span>{/if}
						{#if edited(f)}
							{#if LONG.has(f.key)}
								<details class="was">
									<summary>What Hideout had</summary>
									<div class="text">{f.original || 'Empty'}</div>
								</details>
							{:else}
								<span class="hint">Hideout had: {f.original || 'empty'}</span>
							{/if}
						{/if}
					</div>
				{/each}
			</div>
		</Panel>
	{/each}
</form>

{#if changed}
	<div class="save card">
		<span>{changed} unsaved {changed === 1 ? 'change' : 'changes'}</span>
		<button type="button" class="btn small ghost" onclick={() => (values = start())}>Undo</button>
		<button class="btn small" form="unified-edit">Save</button>
	</div>
{/if}

<style>
	.warnings {
		margin: 0 0 var(--s-2);
		padding-left: var(--s-5);
		color: var(--warn-ink);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.tabs {
		display: flex;
		gap: var(--s-2);
	}
	.tabs button {
		padding: var(--s-1) var(--s-4);
		font: inherit;
		font-weight: 600;
		color: var(--text);
		background: none;
		border: 1px solid var(--line);
		border-radius: var(--r-round);
		cursor: pointer;
	}
	.tabs button:hover {
		background: color-mix(in srgb, var(--text) 8%, transparent);
	}
	.tabs button[aria-selected='true'] {
		color: var(--on-band);
		background: var(--band);
		border-color: var(--band);
	}
	.view {
		display: grid;
		gap: var(--s-5);
	}
	.view[hidden] {
		display: none;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
		gap: var(--s-4);
		margin: 0;
	}
	.item {
		display: block;
		min-width: 0;
	}
	.item + .item {
		margin-top: 0;
	}
	.wide {
		grid-column: 1 / -1;
	}
	dt {
		display: flex;
		gap: var(--s-2);
		align-items: center;
		font-size: var(--fs-1);
		font-weight: 600;
		color: var(--muted);
		margin-bottom: var(--s-1);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.shots {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.shots img {
		max-height: 220px;
		max-width: 100%;
		border: 1px solid var(--line);
		border-radius: var(--r-1);
	}
	.head {
		display: flex;
		gap: var(--s-2);
		align-items: baseline;
	}
	.head label {
		margin-bottom: var(--s-1);
	}
	.link {
		padding: 0;
		font: inherit;
		font-size: var(--fs-1);
		color: var(--link);
		background: none;
		border: 0;
		text-decoration: underline;
		cursor: pointer;
	}
	.was {
		margin-top: var(--s-2);
		padding: var(--s-2) var(--s-3);
		font-size: var(--fs-1);
		background: var(--well);
		border-radius: var(--r-1);
	}
	.was summary {
		cursor: pointer;
		color: var(--muted);
	}
	.key {
		margin: 0;
	}
	.save {
		position: sticky;
		bottom: var(--s-4);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		box-shadow: var(--halo);
		z-index: 2;
	}
	.save span {
		margin-right: auto;
		font-weight: 600;
	}
</style>
