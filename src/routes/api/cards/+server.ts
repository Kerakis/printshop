import { json, error as httpError } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';

interface Card {
	id: string;
	name: string;
	set_code: string;
	set_name: string;
	collector_number: string;
	released_at: string | null;
	finishes: string; // JSON string
}

export const GET: RequestHandler = async ({ url }) => {
	const name = (url.searchParams.get('name') || '').trim();

	if (!name) {
		return httpError(400, 'Missing required query parameter: name');
	}

	if (!env.MTG_CARDS_DB) {
		return httpError(500, 'D1 database not configured');
	}

	try {
		// Try exact match first (case-insensitive).
		// Keep this as `name = ? COLLATE NOCASE`, never `lower(name) = lower(?)`:
		// wrapping the column in a function makes idx_cards_name (name COLLATE NOCASE)
		// unusable, turning every lookup into a ~535k-row full scan of the D1 table.
		const exactQuery = `
			SELECT id, name, set_code, set_name, collector_number, released_at, finishes
			FROM cards
			WHERE name = ? COLLATE NOCASE
			ORDER BY (released_at IS NULL) ASC, released_at ASC, CAST(collector_number AS INTEGER) ASC
			LIMIT 1
		`;

		let result = await env.MTG_CARDS_DB.prepare(exactQuery).bind(name).first<Card>();

		// Fallback to prefix search if no exact match. Anchored (`foo%`, not
		// `%foo%`) so SQLite's LIKE optimization can range-scan idx_cards_name:
		// a leading wildcard defeats every index and full-scans the table.
		// ponytail: prefix-only, so it won't match mid-name terms. Add FTS5 if
		// real substring search is ever needed.
		// No ESCAPE clause: it would disable the LIKE optimization. Instead reject
		// names containing LIKE wildcards — no real card name has one, and an
		// unescaped `%` from user input would scan the whole table.
		if (!result && !/[%_]/.test(name)) {
			const likeQuery = `
				SELECT id, name, set_code, set_name, collector_number, released_at, finishes
				FROM cards
				WHERE name LIKE ?
				ORDER BY (released_at IS NULL) ASC, released_at ASC, CAST(collector_number AS INTEGER) ASC
				LIMIT 1
			`;
			result = await env.MTG_CARDS_DB.prepare(likeQuery).bind(`${name}%`).first<Card>();
		}

		if (!result) {
			return json({ found: false, card: null }, { status: 404 });
		}

		// Parse finishes JSON to determine foil status
		let foilStatus = '';
		try {
			const finishes = JSON.parse(result.finishes || '[]');
			if (finishes.includes('foil')) foilStatus = 'F';
			else if (finishes.includes('etched')) foilStatus = 'E';
		} catch {
			// Ignore parsing errors
		}

		return json({
			found: true,
			card: {
				...result,
				foilStatus
			}
		});
	} catch (err) {
		console.error('D1 query error:', err);
		return httpError(500, 'Failed to query card database');
	}
};
