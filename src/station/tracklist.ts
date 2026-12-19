/**
 * A line of public/tracklists/<episode>.json: milliseconds into the show, and
 * "Artist - Song". `pnpm catalogue` writes them in order
 */
export type Track = [at: number, name: string];
