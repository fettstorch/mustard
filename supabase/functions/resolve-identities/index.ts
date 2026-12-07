import { createClient } from 'jsr:@supabase/supabase-js@2'
import { fetchIdentitiesForUsers } from '../_shared/identities.ts'

// Public: Mustard userIds (UUIDs) → their linked provider identities, so any
// client can turn a note's author id into a renderable Bluesky/GitHub profile.
// Notes and their author ids are already publicly readable, so this mapping
// needs no login.
//
// POST { userIds: string[] } → { identities: IdentityRow[] }

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
}

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let body: { userIds?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  try {
    return json({ identities: await fetchIdentitiesForUsers(supabase, body?.userIds) })
  } catch (error) {
    console.error('[resolve-identities] Unhandled error:', error)
    return json({ error: error instanceof Error ? error.message : 'Internal server error' }, 500)
  }
})
