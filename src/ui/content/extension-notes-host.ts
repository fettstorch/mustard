import { markRaw } from 'vue'
import type { Observable } from '@fettstorch/jule'
import type { NotesHost } from '@fettstorch/mustard-notes/ui/notes-host'
import {
  createDeleteCommentMessage,
  createGetLinkPreviewImageMessage,
  createGetSubscriptionsMessage,
  createMarkNotificationsSeenForNoteMessage,
  createSetUserSubscriptionMessage,
  createUpsertCommentMessage,
  sendMessage,
  type Message,
} from '@/shared/messaging'
import MustardCommentEditor from './note/MustardCommentEditor.vue'

/**
 * The extension's side of the shared note components: comment writes and
 * notification acknowledgements flow through `event` (bridged to the
 * background by the surface that owns it), everything else asks the
 * background directly.
 */
export function createExtensionNotesHost(event: Observable<Message>): NotesHost {
  return {
    markNotificationsSeen: (noteId) =>
      event.emit(createMarkNotificationsSeenForNoteMessage(noteId)),
    submitComment: (noteId, content) => event.emit(createUpsertCommentMessage(noteId, content)),
    deleteComment: (commentId, noteId) => event.emit(createDeleteCommentMessage(commentId, noteId)),
    commentEditor: markRaw(MustardCommentEditor),
    commentCallToAction: {
      label: 'Log in to comment',
      // Open the extension popup so the user can log in.
      href: '#',
      onPress: () => void sendMessage({ type: 'OPEN_POPUP' }).catch(() => {}),
    },
    async isSubscribedToUser(userId) {
      const subscriptions = await sendMessage(createGetSubscriptionsMessage())
      return subscriptions.some((item) => item.kind === 'user' && item.targetUserId === userId)
    },
    async setUserSubscription(userId, subscribed) {
      await sendMessage(createSetUserSubscriptionMessage(userId, subscribed))
    },
    loadLinkPreviewImage: (path) => sendMessage(createGetLinkPreviewImageMessage(path)),
  }
}
