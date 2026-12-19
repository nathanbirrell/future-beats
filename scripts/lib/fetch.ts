// Requests shared by the catalogue and tracklist scripts

const ATTEMPTS = 4;
const BACKOFF_MS = 5000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Fetches a page, waiting longer before each retry of one that isn't accepted */
export async function fetchWithRetry(
  url: string,
  accept: (response: Response) => boolean = (response) => response.ok,
  wait = sleep,
): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url);
    if (accept(response)) return response;
    if (attempt >= ATTEMPTS)
      throw new Error(`HTTP ${response.status} for ${url}`);
    await wait(attempt * BACKOFF_MS);
  }
}

/** Soulection's published shows, from its database. `params` adds to the query */
export async function readShows<T>(
  params: Record<string, string>,
): Promise<T[]> {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = process.env;
  if (!url || !key) throw new Error("Missing Supabase variables in .env.local");

  const query = new URLSearchParams({
    profile: "eq.QiEFFErt688",
    state: "eq.published",
    ...params,
  });
  const response = await fetch(`${url}/rest/v1/shows?${query}`, {
    headers: { apikey: key },
  });
  if (!response.ok) throw new Error(`Supabase: HTTP ${response.status}`);
  return response.json() as Promise<T[]>;
}
