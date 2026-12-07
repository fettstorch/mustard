import type { SupabaseClient } from '@supabase/supabase-js'
import type { LinkPreview } from '../model/LinkPreview'
import type { MustardNote } from '../model/MustardNote'
import type { MustardComment } from '../model/MustardComment'
import type { ElementAnchorData } from '../model/MustardNoteElementAnchorData'
import { LIMITS } from '../shared/constants'
import { extractFirstLinkUrl, normalizeHttpUrl } from '../shared/link-preview'

export type DbLinkPreview = Omit<LinkPreview, 'imageDataUrl' | 'imageUrl'>

export interface DbNote {
  id: string
  author_id: string
  page_url: string
  content: string
  link_preview?: DbLinkPreview | null
  element_anchor_data?: ElementAnchorData | null
  mentions: string[]
  element_selector: string | null
  relative_position_x: number
  relative_position_y: number
  click_position_x: number
  click_position_y: number
  updated_at: string
}

export interface DbComment {
  id: string
  note_id: string
  author_id: string
  content: string
  mentions: string[]
  created_at: string
  updated_at: string
}

export const LINK_PREVIEW_BUCKET = 'link-preview-thumbnails'
const QUERY_BATCH_SIZE = 200

export function isLinkPreviewThumbnailPath(path: unknown): path is string {
  return typeof path === 'string' && /^global\/[0-9a-f]{64}\.webp$/.test(path)
}

export function fromDbThumbnailPath(preview: DbLinkPreview | null | undefined): string | undefined {
  return isLinkPreviewThumbnailPath(preview?.thumbnailPath) ? preview.thumbnailPath : undefined
}

function fromDbLinkPreview(
  value: DbLinkPreview | null | undefined,
  content: string,
): LinkPreview | undefined {
  const url = value && typeof value.url === 'string' ? normalizeHttpUrl(value.url) : undefined
  if (!value || !url || url !== extractFirstLinkUrl(content)) return undefined
  const optionalText = (field: keyof DbLinkPreview, maxLength: number): string | undefined => {
    const item = value[field]
    return typeof item === 'string' ? item.slice(0, maxLength) : undefined
  }
  const title = optionalText('title', 200)
  const description = optionalText('description', 300)
  const siteName = optionalText('siteName', 80)
  const thumbnailPath = fromDbThumbnailPath(value)
  return {
    url: url.slice(0, LIMITS.PAGE_URL_MAX_LENGTH),
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    ...(siteName ? { siteName } : {}),
    ...(thumbnailPath ? { thumbnailPath } : {}),
  }
}

export function dbNoteToMustardNote(row: DbNote, reposterIds: string[] = []): MustardNote {
  const linkPreview = fromDbLinkPreview(row.link_preview, row.content)
  return {
    id: row.id,
    authorId: row.author_id,
    content: row.content,
    ...(linkPreview ? { linkPreview } : {}),
    reposterIds,
    anchorData: {
      pageUrl: row.page_url,
      elementSelector: row.element_selector,
      relativePosition: { xP: row.relative_position_x, yP: row.relative_position_y },
      clickPosition: { xVw: row.click_position_x, yPx: row.click_position_y },
      ...(row.element_anchor_data ? { elementAnchorData: row.element_anchor_data } : {}),
    },
    updatedAt: new Date(row.updated_at),
  }
}

export async function fetchRepostersForNotes(supabase: SupabaseClient, noteIds: string[]) {
  const byNoteId = new Map<string, string[]>()
  for (let i = 0; i < noteIds.length; i += QUERY_BATCH_SIZE) {
    const { data, error } = await supabase
      .from('reposts')
      .select('note_id, reposter_id')
      .in('note_id', noteIds.slice(i, i + QUERY_BATCH_SIZE))
    if (error) throw new Error(`Supabase reposts query failed: ${error.message}`)
    for (const row of data ?? []) {
      const list = byNoteId.get(row.note_id) ?? []
      list.push(row.reposter_id)
      byNoteId.set(row.note_id, list)
    }
  }
  return byNoteId
}

export async function queryPublishedNotes(
  supabase: SupabaseClient,
  pageKey: string,
): Promise<MustardNote[]> {
  const { data, error } = await supabase
    .from('notes')
    .select('*')
    .eq('page_url', pageKey)
    .limit(500)
  if (error) throw new Error(`Supabase all-notes query failed: ${error.message}`)
  const rows: DbNote[] = data ?? []
  const reposters = await fetchRepostersForNotes(
    supabase,
    rows.map((row) => row.id),
  )
  return rows.map((row) => dbNoteToMustardNote(row, reposters.get(row.id)))
}

export async function queryPublishedComments(
  supabase: SupabaseClient,
  noteIds: string[],
): Promise<Map<string, MustardComment[]>> {
  const result = new Map<string, MustardComment[]>()
  for (const id of noteIds) result.set(id, [])
  for (let i = 0; i < noteIds.length; i += QUERY_BATCH_SIZE) {
    const { data, error } = await supabase
      .from('comments')
      .select('*')
      .in('note_id', noteIds.slice(i, i + QUERY_BATCH_SIZE))
      .order('created_at', { ascending: true })
    if (error) throw new Error(`Failed to query comments: ${error.message}`)
    const rows: DbComment[] = data ?? []
    for (const row of rows) {
      result.get(row.note_id)!.push({
        id: row.id,
        noteId: row.note_id,
        authorId: row.author_id,
        content: row.content,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at),
      })
    }
  }
  return result
}
