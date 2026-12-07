import type { LinkedIdentity, UserProfile } from '../model/UserProfile'
import { githubAvatarUrl } from '../shared/providers'
import { MustardProfileServiceBsky } from './bluesky-profiles'

export type PublicBackend = { supabaseUrl: string; supabaseKey: string }

type RawIdentity = {
  user_id: string
  provider: string
  provider_account_id: string
  handle?: string | null
}

/**
 * Resolve a batch of Mustard userIds (UUIDs) → their linked provider identities,
 * so an opaque author UUID can become a renderable provider profile (atproto
 * DID → bsky profile, github login → avatar). Public endpoint: no login needed.
 *
 * Non-UUID ids (legacy DIDs, mention sentinels) are ignored server-side and
 * simply won't appear in the returned map.
 */
async function resolveIdentities(
  { supabaseUrl, supabaseKey }: PublicBackend,
  userIds: string[],
): Promise<Map<string, LinkedIdentity[]>> {
  const resp = await fetch(`${supabaseUrl}/functions/v1/resolve-identities`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: supabaseKey,
    },
    body: JSON.stringify({ userIds }),
  })
  if (!resp.ok) {
    throw new Error(`resolve-identities ${resp.status}: ${(await resp.text()).slice(0, 200)}`)
  }

  // Trusted response shape of our own edge function.
  const data: { identities?: RawIdentity[] } = await resp.json()
  const rows = data.identities ?? []
  const map = new Map<string, LinkedIdentity[]>()
  for (const r of rows) {
    const list = map.get(r.user_id) ?? []
    list.push({
      provider: r.provider as LinkedIdentity['provider'],
      providerAccountId: r.provider_account_id,
      handle: r.handle ?? undefined,
    })
    map.set(r.user_id, list)
  }
  return map
}

export function buildGithubProfile(id: string, login: string | undefined): UserProfile {
  return {
    type: 'github',
    id,
    handle: login ?? id,
    displayName: login ?? id,
    avatarUrl: login ? githubAvatarUrl(login) : undefined,
  }
}

export function createPublicProfileService(
  backend: PublicBackend,
  bluesky = new MustardProfileServiceBsky(),
) {
  return async (userIds: string[]): Promise<Record<string, UserProfile | null>> => {
    const profiles: Record<string, UserProfile | null> = {}
    if (!userIds.length) return profiles
    const identities = await resolveIdentities(backend, userIds).catch((error) => {
      console.warn('Mustard could not resolve identities:', error)
      return new Map<string, LinkedIdentity[]>()
    })
    const didByUser = new Map<string, string>()
    for (const id of userIds) {
      const linked = identities.get(id)
      const bluesky = linked?.find((identity) => identity.provider === 'atproto')
      const github = linked?.find((identity) => identity.provider === 'github')
      profiles[id] = null
      if (bluesky) didByUser.set(id, bluesky.providerAccountId)
      else if (github) profiles[id] = buildGithubProfile(id, github.handle)
    }

    const byDid = await bluesky.getProfiles([...new Set(didByUser.values())])
    for (const [id, did] of didByUser) {
      const profile = byDid[did]
      if (profile) profiles[id] = { ...profile, id }
    }
    return profiles
  }
}
