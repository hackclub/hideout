export type CountedWindow = { projects: string[]; end: Date };

// Hours count from the season start, but never twice: the window opens where the latest
// earlier window that used any of these Hackatime projects ended.
export function hoursStart(seasonStart: Date, names: string[], earlier: CountedWindow[]) {
	const picked = new Set(names);
	let start = seasonStart;
	for (const w of earlier)
		if (w.end > start && w.projects.some((p) => picked.has(p))) start = w.end;
	return start;
}
