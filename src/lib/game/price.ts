export const AVG_ACORNS_PER_HOUR = 20;

export function itemPrice(valueCents: number, multiplier: number, acornCents: number) {
	return Math.max(1, Math.round((valueCents / acornCents) * multiplier));
}
