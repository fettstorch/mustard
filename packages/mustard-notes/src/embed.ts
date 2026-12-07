import { createApp } from 'vue'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { subject } from '@fettstorch/jule'
import { createPublicProfileService } from './data/identities'
import { MustardProfileServiceBsky } from './data/bluesky-profiles'
import {
  isLinkPreviewThumbnailPath,
  LINK_PREVIEW_BUCKET,
  queryPublishedComments,
  queryPublishedNotes,
} from './data/published'
import type { MustardNote } from './model/MustardNote'
import { extractMentions } from './shared/mentions'
import { siteStrategyFor } from './shared/site-strategies'
import { hasExtension, PRESENCE_REPLY } from './presence'
import { createMustardState } from './ui/mustard-state'
import { NOTES_HOST_KEY } from './ui/notes-host'
import ReadOnlyNotes from './ui/ReadOnlyNotes.vue'
import './styles/content.css'

export { hasExtension } from './presence'
export type { MustardNote } from './model/MustardNote'

const backend = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
}

export type LoadOptions = {
  /** URL whose published notes to load. Defaults to the current page URL. */
  pageUrl?: string
}

export type MountOptions = LoadOptions & {
  /** Previously loaded notes, in render order. An empty array shows nothing. */
  notes?: readonly MustardNote[]
}

export type MustardEmbed = {
  ready: Promise<void>
  unmount(): void
}

function createPublicClient(signal?: AbortSignal): SupabaseClient {
  return createClient(backend.supabaseUrl, backend.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(signal && { global: { fetch: (input, init) => fetch(input, { ...init, signal }) } }),
  })
}

async function loadPageNotes(supabase: SupabaseClient, pageUrl: string): Promise<MustardNote[]> {
  const keys = new Set(siteStrategyFor(pageUrl).getPageKeys())
  const lists = await Promise.all([...keys].map((key) => queryPublishedNotes(supabase, key)))
  return lists.flat().sort((a, b) => +a.updatedAt - +b.updatedAt)
}

/** Load published notes without rendering or fetching threads or author profiles. */
export function loadMustardNotes({ pageUrl = location.href }: LoadOptions = {}): Promise<
  MustardNote[]
> {
  return loadPageNotes(createPublicClient(), pageUrl)
}

function installUrlForBrowser(userAgent: string): string {
  const firefox = userAgent.includes('Firefox')
  const chromium = userAgent.includes('Chrome') || userAgent.includes('Chromium')
  if (firefox && !chromium) return 'https://firefox.mustardnotes.com/'
  if (chromium && !firefox) return 'https://chrome.mustardnotes.com/'
  return 'https://mustardnotes.com/'
}

/** Show existing published notes for the current page, unless Mustard is active. */
export function mountMustardNotes({ pageUrl = location.href, notes }: MountOptions = {}):
  | MustardEmbed
  | undefined {
  if (hasExtension()) return

  const abort = new AbortController()
  const root = document.createElement('div')
  root.className = 'mustard-embed mustard-surface'
  const state = createMustardState()
  const app = createApp(ReadOnlyNotes)
  let mounted = false
  let frame = 0
  const observer = new MutationObserver((records) => {
    if (hasExtension()) {
      unmount()
    } else if (mounted && !frame && records.some((record) => !root.contains(record.target))) {
      frame = requestAnimationFrame(() => {
        frame = 0
        state.domTick++
      })
    }
  })

  function unmount() {
    if (abort.signal.aborted) return
    abort.abort()
    observer.disconnect()
    if (frame) cancelAnimationFrame(frame)
    if (mounted) app.unmount()
    root.remove()
  }

  // A newer extension announces itself immediately; the DOM observer also
  // catches older builds that add their host after this package has started.
  document.addEventListener(PRESENCE_REPLY, unmount, { signal: abort.signal })
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-mustard-installed'],
  })
  return {
    ready: load().catch((error: unknown) => {
      if (abort.signal.aborted) return
      unmount()
      throw error
    }),
    unmount,
  }

  async function load() {
    const supabase = createPublicClient(abort.signal)
    const visibleNotes = notes ? [...notes] : await loadPageNotes(supabase, pageUrl)
    if (abort.signal.aborted) return
    if (!visibleNotes.length) {
      unmount()
      return
    }
    state.notes = visibleNotes

    const bluesky = new MustardProfileServiceBsky()
    const resolveUsers = createPublicProfileService(backend, bluesky)
    const users = new Set<string>()
    const mentions = new Set<string>()
    const noteIds: string[] = []
    for (const note of state.notes) {
      noteIds.push(note.id!)
      users.add(note.authorId)
      for (const reposter of note.reposterIds) users.add(reposter)
      collectMentions(note.content)
    }
    const comments = await queryPublishedComments(supabase, noteIds)
    if (abort.signal.aborted) return
    for (const [noteId, thread] of comments) {
      state.comments[noteId] = thread
      state.commentsLoadState[noteId] = 'loaded'
      for (const comment of thread) {
        users.add(comment.authorId)
        collectMentions(comment.content)
      }
    }

    function collectMentions(content: string) {
      for (const mention of extractMentions(content)) {
        if (mention.provider === 'atproto') mentions.add(mention.accountId)
      }
    }

    const profiles = Promise.all([resolveUsers([...users]), bluesky.getProfiles([...mentions])])
    if (!document.body) {
      const bodyReady = subject<void>()
      document.addEventListener('DOMContentLoaded', () => bodyReady.resolve(), {
        once: true,
        signal: abort.signal,
      })
      abort.signal.addEventListener('abort', () => bodyReady.resolve(), { once: true })
      await bodyReady
    }
    if (abort.signal.aborted || hasExtension()) {
      unmount()
      return
    }

    app.provide('mustardState', state)
    app.provide(NOTES_HOST_KEY, {
      commentCallToAction: {
        label: 'Get Mustard to join the conversation',
        href: installUrlForBrowser(navigator.userAgent),
      },
      async loadLinkPreviewImage(path) {
        if (isLinkPreviewThumbnailPath(path)) {
          return supabase.storage.from(LINK_PREVIEW_BUCKET).getPublicUrl(path).data.publicUrl
        }
      },
    })
    document.body.append(root)
    app.mount(root)
    mounted = true
    const [authors, mentioned] = await profiles
    if (!abort.signal.aborted) Object.assign(state.profiles, authors, mentioned)
  }
}
