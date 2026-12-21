<script lang="ts">
	import { hrs } from './format.js';
	import { telescreenLabel, type TelescreenRow } from '#lib/game/telescreen.js';

	let { row }: { row: TelescreenRow } = $props();
</script>

{#if !row.sent}
	{#if row.error}
		<span class="tag warn">Not sent</span>
		<span class="muted small">{row.error}</span>
	{:else}
		<span class="muted">Sending soon</span>
	{/if}
{:else}
	<strong>{telescreenLabel(row)}</strong>
	{#if row.creditedHours !== null}
		<span class="muted small">{hrs(row.creditedHours)} counted</span>
	{/if}
	{#if row.deductHours !== null}
		<span class="muted small">deduct {hrs(row.deductHours)}</span>
	{/if}
	{#if row.note}
		<p class="quote small">{row.note}</p>
	{/if}
{/if}
