import { inject, type Component, type InjectionKey } from 'vue'

/**
 * Everything the note components need from whoever renders them. The
 * extension implements it by talking to its background; a plain web page
 * implements it read-only. Keeping these few side effects behind one interface
 * is what lets both surfaces render the exact same components.
 */
export type NotesHost = {
  markNotificationsSeen?(noteId: string): void
  submitComment?(noteId: string, content: string): void
  deleteComment?(commentId: string, noteId: string): void
  /** Extension composer: receives `profile`/`pending`, emits `submit`, exposes `focusInput`. */
  commentEditor?: Component
  commentCallToAction: { label: string; href: string; onPress?: () => void }
  isSubscribedToUser?(userId: string): Promise<boolean>
  setUserSubscription?(userId: string, subscribed: boolean): Promise<void>
  loadLinkPreviewImage(path: string): Promise<string | undefined>
}

export const NOTES_HOST_KEY: InjectionKey<NotesHost> = Symbol('mustard-notes-host')

export function useNotesHost(): NotesHost {
  const host = inject(NOTES_HOST_KEY)
  if (!host) throw new Error('mustard-notes: no NotesHost provided')
  return host
}
