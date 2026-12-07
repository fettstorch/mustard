import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

// Lookups against the service-role-only `identities` table, shared by the
// public `resolve-identities` function and auth-bridge.

export type IdentityRow = {
  user_id: string
  provider: string
  provider_account_id: string
  handle: string | null
}

const IDENTITY_COLUMNS = 'user_id, provider, provider_account_id, handle'
// Keeps each `.in()` filter's URL comfortably short.
const IDENTITY_BATCH = 200
// Mustard user_ids are UUIDs. Anything else (legacy DIDs from old notes, mention
// sentinels) is not a user_id and would error the uuid filter.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Run `fn` over `items` in fixed-size batches and flatten the results. */
async function inBatches<T, R>(
  items: T[],
  size: number,
  fn: (batch: T[]) => Promise<R[]>,
): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await fn(items.slice(i, i + size))))
  }
  return out
}

/**
 * Mustard userIds (UUIDs) → every identity linked to them. Accepts the raw
 * request value: non-array input, non-strings and non-UUIDs are ignored.
 */
export async function fetchIdentitiesForUsers(
  supabase: SupabaseClient,
  userIds: unknown,
): Promise<IdentityRow[]> {
  if (!Array.isArray(userIds)) return []
  const uuids = [...new Set(userIds.filter((id) => typeof id === 'string' && UUID_RE.test(id)))]
  return inBatches(uuids, IDENTITY_BATCH, async (batch) => {
    const { data, error } = await supabase
      .from('identities')
      .select(IDENTITY_COLUMNS)
      .in('user_id', batch)
    if (error) throw new Error(`resolve-identities failed: ${error.message}`)
    return (data ?? []) as IdentityRow[]
  })
}

/** Look up identities by (provider, provider_account_id), batched. */
export async function fetchIdentitiesIn(
  supabase: SupabaseClient,
  provider: string,
  accountIds: string[],
): Promise<IdentityRow[]> {
  return inBatches(accountIds, IDENTITY_BATCH, async (batch) => {
    const { data, error } = await supabase
      .from('identities')
      .select(IDENTITY_COLUMNS)
      .eq('provider', provider)
      .in('provider_account_id', batch)
    if (error) throw new Error(`identities lookup failed: ${error.message}`)
    return (data ?? []) as IdentityRow[]
  })
}
