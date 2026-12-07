import type { MustardComment } from '@fettstorch/mustard-notes/model/MustardComment'
import type { MustardCommentsService } from './MustardCommentsService'
import { supabase } from '@/background/supabase-client'
import { LIMITS } from '@fettstorch/mustard-notes/shared/constants'
import { measureContent } from '@fettstorch/mustard-notes/shared/content-length'
import { deriveMentions } from '@fettstorch/mustard-notes/shared/mentions'
import { RateLimitError } from '@/shared/errors'

import { queryPublishedComments, type DbComment } from '@fettstorch/mustard-notes/data/published'

export class MustardCommentsServiceRemote implements MustardCommentsService {
  queryComments(noteIds: string[]): Promise<Map<string, MustardComment[]>> {
    return queryPublishedComments(supabase, noteIds)
  }

  async upsertComment(comment: MustardComment): Promise<void> {
    if (comment.content.length === 0) {
      throw new Error('Comment content must not be empty')
    }
    if (measureContent(comment.content, LIMITS.COMMENT_CONTENT_MAX_LENGTH).overLimit) {
      throw new Error(
        `Comment content exceeds ${LIMITS.COMMENT_CONTENT_MAX_LENGTH} character limit`,
      )
    }

    const row: Partial<DbComment> = {
      note_id: comment.noteId,
      author_id: comment.authorId,
      content: comment.content,
      // Mentions are derived from content at this write boundary (content is the
      // source of truth); the column exists only for the notification trigger.
      mentions: deriveMentions(comment.content),
      updated_at: comment.updatedAt.toISOString(),
    }

    if (comment.id) {
      const { error } = await supabase.from('comments').update(row).eq('id', comment.id)
      if (error) {
        throw new Error(`Failed to update comment: ${error.message}`)
      }
    } else {
      const result = await supabase.from('comments').insert(row)
      if (result.error) {
        if (result.status === 429) throw new RateLimitError()
        throw new Error(`Failed to insert comment: ${result.error.message}`)
      }
    }
  }

  async deleteComment(commentId: string): Promise<void> {
    const { error } = await supabase.from('comments').delete().eq('id', commentId)
    if (error) {
      throw new Error(`Failed to delete comment: ${error.message}`)
    }
  }
}
