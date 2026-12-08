import { describe, expect, it } from 'vitest';
import { hoursStart } from '../../src/lib/game/hoursWindow.js';

const season = new Date('2026-11-24T05:00:00Z');
const at = (s: string) => new Date(s);

describe('ship hours window start', () => {
	it('starts at the season start when nothing was counted before', () => {
		expect(hoursStart(season, ['a'], [])).toEqual(season);
	});

	it('ignores earlier windows that used other projects', () => {
		const earlier = [{ projects: ['b'], end: at('2026-12-01T00:00:00Z') }];
		expect(hoursStart(season, ['a'], earlier)).toEqual(season);
	});

	it('starts after an earlier ship that used the same project', () => {
		const earlier = [{ projects: ['a', 'b'], end: at('2026-11-30T12:00:00Z') }];
		expect(hoursStart(season, ['a'], earlier)).toEqual(at('2026-11-30T12:00:00Z'));
	});

	it('takes the latest end across ships and break claims', () => {
		const earlier = [
			{ projects: ['a'], end: at('2026-11-30T12:00:00Z') },
			{ projects: ['a'], end: at('2026-12-08T05:00:00Z') },
			{ projects: ['c'], end: at('2026-12-20T00:00:00Z') },
			{ projects: ['a'], end: at('2026-12-01T00:00:00Z') }
		];
		expect(hoursStart(season, ['a', 'b'], earlier)).toEqual(at('2026-12-08T05:00:00Z'));
	});

	it('never starts before the season', () => {
		const earlier = [{ projects: ['a'], end: at('2026-11-01T00:00:00Z') }];
		expect(hoursStart(season, ['a'], earlier)).toEqual(season);
	});
});
