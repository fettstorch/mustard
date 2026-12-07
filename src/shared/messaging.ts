import type { DtoMustardNote } from './dto/DtoMustardNote'
import type { DtoMustardComment } from './dto/DtoMustardComment'
import type { DtoMyPagesOverview } from './dto/DtoMyPagesOverview'
import type { DtoMustardNotification } from './dto/DtoMustardMention'
import type { Satisfies } from '@fettstorch/mustard-notes/shared/Satisfies'
import type {
  UserProfile,
  UserId,
  LinkedIdentity,
  UserProfileType,
} from '@fettstorch/mustard-notes/model/UserProfile'
import type { MentionTarget } from '@fettstorch/mustard-notes/shared/mentions'
import type { BskyProfile } from '@fettstorch/mustard-notes/model/BskyProfile'
import type { MentionCandidate } from './model/MentionCandidate'
import type { LinkPreview } from '@fettstorch/mustard-notes/model/LinkPreview'
import type { ExtensionUpdateState } from './extension-update'
import type {
  ResolvedSubscriptionIdentities,
  Subscription,
  SubscriptionIdentityTarget,
} from './model/Subscription'

type BaseMessage = {
  type: string
}

// Message to trigger opening the note editor (anchor data captured in content script)
export type OpenNoteEditorMessage = Satisfies<
  BaseMessage,
  {
    type: 'OPEN_NOTE_EDITOR'
  }
>

// Message to create or update a mustard note
export type UpsertNoteMessage = Satisfies<
  BaseMessage,
  {
    type: 'UPSERT_NOTE'
    data: Omit<DtoMustardNote, 'id' | 'authorId'>
    target: 'local' | 'remote'
    /** When publishing, the local note ID to delete after successful remote publish */
    localNoteIdToDelete?: string
    /**
     * The page key the local note is stored under, when it differs from the
     * published anchor's (a pre-upgrade draft keyed by the legacy appview URL
     * publishes under the canonical AT-URI). Deletion must use this key.
     */
    localNotePageUrl?: string
  }
>

// Message to query notes for a page (response: DtoMustardNote[])
export type QueryNotesMessage = Satisfies<
  BaseMessage,
  {
    type: 'QUERY_NOTES'
    pageUrl: string
    /**
     * When true, return every published note on the page (ignoring the viewer's
     * follow graph). Powers the one-shot "Show all notes on this page" action.
     * Defaults to the normal follow-filtered query when omitted.
     */
    includeAllAuthors?: boolean
  }
>

// Message to fetch specific notes by id on a page, ignoring the follow graph
// (response: DtoMustardNote[]). Deep-link repair only: when a notification
// points at a note outside the follow/repost/mention channels (e.g. a joined
// thread on an unfollowed author's note), this loads just that note instead
// of reloading the whole page via `includeAllAuthors`.
// Batched note query for atproto posts embedded in a feed page: one message
// for all visible posts' canonical keys instead of a QUERY_NOTES per post.
export type QueryNotesForPagesMessage = Satisfies<
  BaseMessage,
  {
    type: 'QUERY_NOTES_FOR_PAGES'
    pageUrls: string[]
  }
>

export type QueryNotesByIdsMessage = Satisfies<
  BaseMessage,
  {
    type: 'QUERY_NOTES_BY_IDS'
    pageUrl: string
    noteIds: string[]
  }
>

// Message to ask which note ids on a page have unread comments for the
// current user (response: string[]) — sourced from the notifications table
// directly, so it works even when the notes themselves haven't loaded yet
// (e.g. a joined thread on an unfollowed author's note).
export type QueryUnreadCommentNoteIdsMessage = Satisfies<
  BaseMessage,
  {
    type: 'QUERY_UNREAD_COMMENT_NOTE_IDS'
    pageUrl: string
  }
>

/** Content script → service worker: unfurl the editor's first URL. */
export type GetLinkPreviewMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_LINK_PREVIEW'
    url: string
  }
>

/** Content script → service worker: load one trusted published thumbnail. */
export type GetLinkPreviewImageMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_LINK_PREVIEW_IMAGE'
    thumbnailPath: string
  }
>

// Message to delete a note (response: fresh DtoMustardNote[])
export type DeleteNoteMessage = Satisfies<
  BaseMessage,
  {
    type: 'DELETE_NOTE'
    noteId: string
    pageUrl: string
    authorId: string // 'local' for local notes, DID for remote notes
  }
>

// Background → content scripts: a delete initiated on another extension surface
// succeeded. Tabs cache page notes in memory, so they must invalidate the removed
// note instead of relying on a later query (or exposing it when its hidden ref is
// removed by the options gallery).
export type NoteDeletedMessage = Satisfies<
  BaseMessage,
  {
    type: 'NOTE_DELETED'
    noteId: string
    pageUrl: string
  }
>

// Content script → service worker: repost / un-repost a remote note. A repost is
// a visibility grant — it lets the current user's followers see the note too.
// Response: fresh DtoMustardNote[] for the page (so the avatar stack updates).
export type SetRepostMessage = Satisfies<
  BaseMessage,
  {
    type: 'SET_REPOST'
    noteId: string
    pageUrl: string
    reposted: boolean
  }
>

// AT Protocol auth messages - handled by service worker since popup can close during OAuth flow
export type AtprotoLoginMessage = Satisfies<
  BaseMessage,
  {
    type: 'ATPROTO_LOGIN'
    handle: string
    // When present, link this Bluesky identity to the already-logged-in account
    // ("Connect Bluesky" from Options) instead of creating a separate one.
    currentJwt?: string
  }
>

// GitHub OAuth login — handled by service worker for the same reason as ATProto.
// `currentJwt` is optional: when present, the GitHub identity is linked to the
// already-logged-in Mustard account instead of creating a new one.
export type GithubLoginMessage = Satisfies<
  BaseMessage,
  {
    type: 'GITHUB_LOGIN'
    currentJwt?: string
  }
>

export type GetAtprotoSessionMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_ATPROTO_SESSION'
  }
>

export type AtprotoLogoutMessage = Satisfies<
  BaseMessage,
  {
    type: 'ATPROTO_LOGOUT'
    userId: string
  }
>

// Options page → service worker: unlink one provider from the current account.
// Removing the last identity deletes the account entirely (see auth-bridge).
export type DisconnectProviderMessage = Satisfies<
  BaseMessage,
  {
    type: 'DISCONNECT_PROVIDER'
    provider: string
  }
>

// Batch profile fetch. Two explicitly-separated id spaces so the resolver never
// has to guess an id's kind from its string shape:
//   - userIds: opaque Mustard UUIDs (note/comment authors, reposters, self).
//   - mentions: provider-tagged account ids from @-mention sentinels.
// The response keys profiles by the same id you asked for (UUID or accountId).
export type GetProfilesMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_PROFILES'
    userIds: UserId[]
    mentions: MentionTarget[]
  }
>

// Content script → service worker: the current user's mutuals (people they
// follow who also follow them back). Powers the @-mention autocomplete.
// Response: BskyProfile[] (handle guaranteed).
export type GetMutualsMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_MUTUALS'
  }
>

type GetMutualsResponse = BskyProfile[]

// Popup -> service worker: public Bluesky actor suggestions while entering the
// handle used to initiate OAuth. This deliberately works before authentication.
export type SearchBskyActorsMessage = Satisfies<
  BaseMessage,
  {
    type: 'SEARCH_BSKY_ACTORS'
    query: string
  }
>

type SearchBskyActorsResponse = BskyProfile[]

// Content script → service worker: the github accounts the caller follows who
// are also Mustard users. Combined with mutuals to power @-mention autocomplete.
// Response: GithubMentionCandidate[].
export type GetGithubMentionCandidatesMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_GITHUB_MENTION_CANDIDATES'
  }
>

type GetGithubMentionCandidatesResponse = MentionCandidate[]

export type GetSubscriptionsMessage = Satisfies<BaseMessage, { type: 'GET_SUBSCRIPTIONS' }>

export type ResolveSubscriptionIdentitiesMessage = Satisfies<
  BaseMessage,
  {
    type: 'RESOLVE_SUBSCRIPTION_IDENTITIES'
    targets: SubscriptionIdentityTarget[]
  }
>

export type SetPageSubscriptionMessage = Satisfies<
  BaseMessage,
  {
    type: 'SET_PAGE_SUBSCRIPTION'
    pageKey: string
    subscribed: boolean
  }
>

export type SetUserSubscriptionMessage = Satisfies<
  BaseMessage,
  {
    type: 'SET_USER_SUBSCRIPTION'
    targetUserId: string
    subscribed: boolean
  }
>

export type SetIdentitySubscriptionMessage = Satisfies<
  BaseMessage,
  {
    type: 'SET_IDENTITY_SUBSCRIPTION'
    target: SubscriptionIdentityTarget
    subscribed: boolean
  }
>

// Response types for AT Protocol auth messages.
// userId is the stable Mustard account id (opaque UUID).
// did is the linked atproto DID (if any), for atproto-specific operations.
export type AtprotoSessionResponse = {
  userId: string
  did?: string
  provider?: string
  identities?: LinkedIdentity[]
} | null

// Response type for GET_PROFILES - map of userId to profile (null if not found)
type GetProfilesResponse = Record<string, UserProfile | null>

// Popup → content script: query whether notes are visible on this page
export type GetNotesVisibleMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_NOTES_VISIBLE'
  }
>

// Popup → content script: set whether notes are visible on this page
export type SetNotesVisibleMessage = Satisfies<
  BaseMessage,
  {
    type: 'SET_NOTES_VISIBLE'
    visible: boolean
  }
>

// Popup/background → content script: one-shot "Show all notes on this page". The
// content script re-queries the page ignoring the follow graph, renders the
// result, and returns the resulting note count so the popup can show empty-state
// feedback. Not a persistent mode — a later natural re-query reverts to
// follow-only notes.
export type LoadAllNotesMessage = Satisfies<
  BaseMessage,
  {
    type: 'LOAD_ALL_NOTES'
    /**
     * When true, the content script shows its own on-page toast with the result.
     * Set for the keyboard-shortcut path (no popup is open to render feedback);
     * omitted for the popup button, which renders inline feedback itself.
     */
    withToast?: boolean
  }
>

// Message broadcast to content scripts when session changes (login/logout)
export type SessionChangedMessage = Satisfies<
  BaseMessage,
  {
    type: 'SESSION_CHANGED'
    userId: string | null // null means logged out
    // Providers linked to the account, so content scripts can render
    // provider-specific copy (e.g. the publish warning). Empty when logged out.
    providers: UserProfileType[]
  }
>

// Message broadcast to content scripts when session expired involuntarily (not explicit logout)
export type SessionExpiredMessage = Satisfies<
  BaseMessage,
  {
    type: 'SESSION_EXPIRED'
  }
>

// Content script → service worker: open the extension popup
export type OpenPopupMessage = Satisfies<
  BaseMessage,
  {
    type: 'OPEN_POPUP'
  }
>

// Content script → service worker: open the extension options page. A content
// script can't call browser.runtime.openOptionsPage() itself, so the "note hidden"
// toast routes through the background to point users at the un-hide gallery.
export type OpenOptionsPageMessage = Satisfies<
  BaseMessage,
  {
    type: 'OPEN_OPTIONS_PAGE'
  }
>

// Any extension surface → background: evaluate backend compatibility and the
// installed browser's store through the single assisted update flow.
export type CheckExtensionUpdateMessage = Satisfies<
  BaseMessage,
  {
    type: 'CHECK_EXTENSION_UPDATE'
  }
>

// Content script → background: atomically claim the one in-page toast shown
// for a store version and update state. Popup update notices are intentionally unaffected.
export type ClaimExtensionUpdateToastMessage = Satisfies<
  BaseMessage,
  {
    type: 'CLAIM_EXTENSION_UPDATE_TOAST'
    version: string
    status: 'action-required' | 'ready'
  }
>

// Any extension surface → background: perform the action supported by the current update state.
export type PerformExtensionUpdateActionMessage = Satisfies<
  BaseMessage,
  {
    type: 'PERFORM_EXTENSION_UPDATE_ACTION'
  }
>

// Background → extension surfaces: browser-driven update progress changed after the check returned.
export type ExtensionUpdateStateChangedMessage = Satisfies<
  BaseMessage,
  {
    type: 'EXTENSION_UPDATE_STATE_CHANGED'
    state: ExtensionUpdateState
  }
>

// Content script → service worker: query all comments for a batch of remote note ids.
// Response: Record<noteId, DtoMustardComment[]> (oldest → newest within each list).
export type QueryCommentsMessage = Satisfies<
  BaseMessage,
  {
    type: 'QUERY_COMMENTS'
    noteIds: string[]
  }
>

export type QueryCommentsResponse = Record<string, DtoMustardComment[]>

// Content script → service worker: create a new comment on a remote note.
// Response: fresh DtoMustardComment[] for that note (oldest → newest).
export type UpsertCommentMessage = Satisfies<
  BaseMessage,
  {
    type: 'UPSERT_COMMENT'
    noteId: string
    content: string
  }
>

// Content script → service worker: delete one of my own comments.
// Response: fresh DtoMustardComment[] for that note (oldest → newest).
export type DeleteCommentMessage = Satisfies<
  BaseMessage,
  {
    type: 'DELETE_COMMENT'
    commentId: string
    noteId: string
  }
>

// Content script → service worker: how many unread notifications exist
// for each of these note ids? Response: Record<noteId, number>.
export type QueryNotificationsForNotesMessage = Satisfies<
  BaseMessage,
  {
    type: 'QUERY_NOTIFICATIONS_FOR_NOTES'
    noteIds: string[]
  }
>

export type QueryNotificationsForNotesResponse = Record<string, number>

// Content script → service worker: the recipient has now seen any unread
// comments on this note (the thread was expanded on a page that owns the note).
// Backend deletes all notifications for (recipient, noteId).
// Response: void.
export type MarkNotificationsSeenForNoteMessage = Satisfies<
  BaseMessage,
  {
    type: 'MARK_NOTIFICATIONS_SEEN_FOR_NOTE'
    noteId: string
  }
>

// Popup → service worker: overview of pages where the user has notes or unread
// joined-thread activity, with per-page unread counts. Response: DtoMyPagesOverview.
export type GetMyPagesOverviewMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_MY_PAGES_OVERVIEW'
  }
>

// Popup → service worker: all of the current user's unread notifications.
// Response: DtoMustardNotification[] (newest first).
export type GetMyNotificationsMessage = Satisfies<
  BaseMessage,
  {
    type: 'GET_MY_NOTIFICATIONS'
  }
>

type GetMyNotificationsResponse = DtoMustardNotification[]

// Popup → service worker: the user acted on a notification; delete it.
// Response: void.
export type MarkNotificationSeenMessage = Satisfies<
  BaseMessage,
  {
    type: 'MARK_NOTIFICATION_SEEN'
    notificationId: string
  }
>

// Broadcast: notifications state changed (mark-seen, new fetch with deltas).
// Tells the popup to re-query the overview and lets content scripts know to
// refresh their unread counters if needed.
export type NotificationsChangedMessage = Satisfies<
  BaseMessage,
  {
    type: 'NOTIFICATIONS_CHANGED'
  }
>

// Popup → background: "open this page and focus this note". The background's
// openDeepLink owns the whole routine (persist focus target, refresh the index,
// open the tab) — shared with the native-notification click path; see its
// docstring for why the index refresh matters.
export type OpenDeepLinkMessage = Satisfies<
  BaseMessage,
  {
    type: 'OPEN_DEEP_LINK'
    pageUrl: string
    /** Note to expand + scroll to. null = focus whichever notes have unread comments. */
    noteId: string | null
  }
>

// Discriminated union of all messages - enables type narrowing
export type Message =
  | OpenNoteEditorMessage
  | UpsertNoteMessage
  | QueryNotesMessage
  | QueryNotesForPagesMessage
  | QueryNotesByIdsMessage
  | QueryUnreadCommentNoteIdsMessage
  | GetLinkPreviewMessage
  | GetLinkPreviewImageMessage
  | DeleteNoteMessage
  | NoteDeletedMessage
  | SetRepostMessage
  | AtprotoLoginMessage
  | GithubLoginMessage
  | GetAtprotoSessionMessage
  | AtprotoLogoutMessage
  | DisconnectProviderMessage
  | GetProfilesMessage
  | GetMutualsMessage
  | SearchBskyActorsMessage
  | GetGithubMentionCandidatesMessage
  | GetSubscriptionsMessage
  | ResolveSubscriptionIdentitiesMessage
  | SetPageSubscriptionMessage
  | SetUserSubscriptionMessage
  | SetIdentitySubscriptionMessage
  | GetNotesVisibleMessage
  | SetNotesVisibleMessage
  | LoadAllNotesMessage
  | SessionChangedMessage
  | SessionExpiredMessage
  | OpenPopupMessage
  | OpenOptionsPageMessage
  | CheckExtensionUpdateMessage
  | ClaimExtensionUpdateToastMessage
  | PerformExtensionUpdateActionMessage
  | ExtensionUpdateStateChangedMessage
  | QueryCommentsMessage
  | UpsertCommentMessage
  | DeleteCommentMessage
  | QueryNotificationsForNotesMessage
  | MarkNotificationsSeenForNoteMessage
  | GetMyPagesOverviewMessage
  | GetMyNotificationsMessage
  | MarkNotificationSeenMessage
  | NotificationsChangedMessage
  | OpenDeepLinkMessage

/**
 * Maps each message type to the value its handler resolves with. Drives the
 * typed `sendMessage` / `sendTabMessage` wrappers below so call sites get a
 * precisely-typed response instead of `any` (no more per-call casts).
 *
 * `void` entries are fire-and-forget (broadcasts / one-way notifications).
 */
export const RATE_LIMIT_ERROR_CODE = 'MUSTARD_RATE_LIMIT' as const

export type WriteResponse<T> =
  | { ok: true; data: T }
  | { ok: false; errorCode: typeof RATE_LIMIT_ERROR_CODE }

type MessageResponses = {
  OPEN_NOTE_EDITOR: void
  UPSERT_NOTE: WriteResponse<DtoMustardNote[]>
  QUERY_NOTES: DtoMustardNote[]
  QUERY_NOTES_FOR_PAGES: DtoMustardNote[]
  QUERY_NOTES_BY_IDS: DtoMustardNote[]
  QUERY_UNREAD_COMMENT_NOTE_IDS: string[]
  GET_LINK_PREVIEW: LinkPreview | undefined
  GET_LINK_PREVIEW_IMAGE: string | undefined
  DELETE_NOTE: DtoMustardNote[]
  NOTE_DELETED: void
  SET_REPOST: DtoMustardNote[]
  ATPROTO_LOGIN: { userId: string; did?: string } | null
  GITHUB_LOGIN: { userId: string } | null
  GET_ATPROTO_SESSION: AtprotoSessionResponse
  ATPROTO_LOGOUT: null
  DISCONNECT_PROVIDER: { accountDeleted: boolean } | null
  GET_PROFILES: GetProfilesResponse
  GET_MUTUALS: GetMutualsResponse
  SEARCH_BSKY_ACTORS: SearchBskyActorsResponse
  GET_GITHUB_MENTION_CANDIDATES: GetGithubMentionCandidatesResponse
  GET_SUBSCRIPTIONS: Subscription[]
  RESOLVE_SUBSCRIPTION_IDENTITIES: ResolvedSubscriptionIdentities
  SET_PAGE_SUBSCRIPTION: null
  SET_USER_SUBSCRIPTION: null
  SET_IDENTITY_SUBSCRIPTION: string | null
  GET_NOTES_VISIBLE: boolean
  SET_NOTES_VISIBLE: boolean
  LOAD_ALL_NOTES: number
  SESSION_CHANGED: void
  SESSION_EXPIRED: void
  OPEN_POPUP: void
  OPEN_OPTIONS_PAGE: void
  CHECK_EXTENSION_UPDATE: ExtensionUpdateState
  CLAIM_EXTENSION_UPDATE_TOAST: boolean
  PERFORM_EXTENSION_UPDATE_ACTION: void
  EXTENSION_UPDATE_STATE_CHANGED: void
  QUERY_COMMENTS: QueryCommentsResponse
  UPSERT_COMMENT: WriteResponse<DtoMustardComment[]>
  DELETE_COMMENT: DtoMustardComment[]
  QUERY_NOTIFICATIONS_FOR_NOTES: QueryNotificationsForNotesResponse
  MARK_NOTIFICATIONS_SEEN_FOR_NOTE: null
  GET_MY_PAGES_OVERVIEW: DtoMyPagesOverview
  GET_MY_NOTIFICATIONS: GetMyNotificationsResponse
  MARK_NOTIFICATION_SEEN: null
  NOTIFICATIONS_CHANGED: void
  OPEN_DEEP_LINK: void
}

export type ResponseFor<T extends Message['type']> = MessageResponses[T]

/**
 * Strip Vue reactive Proxies (and any other non-cloneable wrappers) before a
 * message crosses the extension boundary. Firefox's `structuredClone` rejects
 * proxies; Chrome serializes silently. Doing it here means callers never have
 * to remember (see the `cross-browser-webext` skill → Messaging).
 */
function toPlainMessage<M extends Message>(message: M): M {
  return JSON.parse(JSON.stringify(message)) as M
}

/**
 * Send a message to the service worker (and any other extension pages).
 *
 * Use this from a content script or popup to talk to the background. The
 * browser routes `runtime.sendMessage` to extension contexts only — it can NOT
 * target a specific web page's content script, which is why `sendTabMessage`
 * also exists. Response type is inferred from `message.type` (no casts).
 */
export function sendMessage<M extends Message>(message: M): Promise<ResponseFor<M['type']>> {
  return browser.runtime.sendMessage(toPlainMessage(message)) as Promise<ResponseFor<M['type']>>
}

/**
 * Send a message to one specific tab's content script (background → page).
 *
 * The service worker has no `runtime` channel to a given page, so it must
 * address the content script by tab id via `tabs.sendMessage` (this is the
 * inverse direction of `sendMessage`). Used for per-tab pushes like
 * SESSION_CHANGED or asking the active tab whether notes are visible.
 */
export function sendTabMessage<M extends Message>(
  tabId: number,
  message: M,
): Promise<ResponseFor<M['type']>> {
  return browser.tabs.sendMessage(tabId, toPlainMessage(message)) as Promise<ResponseFor<M['type']>>
}

/**
 * Fire-and-forget broadcast of a message to every open tab's content script.
 * Tabs without a listening content script (e.g. opened before the extension
 * loaded) reject silently and are ignored.
 */
export async function broadcastToAllTabs<M extends Message>(message: M): Promise<void> {
  const tabs = await browser.tabs.query({})
  for (const tab of tabs) {
    if (tab.id !== undefined) {
      void sendTabMessage(tab.id, message).catch(() => {})
    }
  }
}

export function createOpenNoteEditorMessage(): OpenNoteEditorMessage {
  return {
    type: 'OPEN_NOTE_EDITOR',
  }
}

export function createUpsertNoteMessage(
  data: Omit<DtoMustardNote, 'id' | 'authorId'>,
  target: 'local' | 'remote',
  localNoteIdToDelete?: string,
  localNotePageUrl?: string,
): UpsertNoteMessage {
  return {
    type: 'UPSERT_NOTE',
    data,
    target,
    localNoteIdToDelete,
    localNotePageUrl,
  }
}

export function createQueryNotesMessage(
  pageUrl: string,
  includeAllAuthors?: boolean,
): QueryNotesMessage {
  return {
    type: 'QUERY_NOTES',
    pageUrl,
    ...(includeAllAuthors ? { includeAllAuthors } : {}),
  }
}

export function createQueryNotesForPagesMessage(pageUrls: string[]): QueryNotesForPagesMessage {
  return { type: 'QUERY_NOTES_FOR_PAGES', pageUrls }
}

export function createQueryNotesByIdsMessage(
  pageUrl: string,
  noteIds: string[],
): QueryNotesByIdsMessage {
  return { type: 'QUERY_NOTES_BY_IDS', pageUrl, noteIds }
}

export function createQueryUnreadCommentNoteIdsMessage(
  pageUrl: string,
): QueryUnreadCommentNoteIdsMessage {
  return { type: 'QUERY_UNREAD_COMMENT_NOTE_IDS', pageUrl }
}

export function createGetLinkPreviewMessage(url: string): GetLinkPreviewMessage {
  return { type: 'GET_LINK_PREVIEW', url }
}

export function createGetLinkPreviewImageMessage(
  thumbnailPath: string,
): GetLinkPreviewImageMessage {
  return { type: 'GET_LINK_PREVIEW_IMAGE', thumbnailPath }
}

export function createDeleteNoteMessage(
  noteId: string,
  pageUrl: string,
  authorId: string,
): DeleteNoteMessage {
  return {
    type: 'DELETE_NOTE',
    noteId,
    pageUrl,
    authorId,
  }
}

export function createSetRepostMessage(
  noteId: string,
  pageUrl: string,
  reposted: boolean,
): SetRepostMessage {
  return {
    type: 'SET_REPOST',
    noteId,
    pageUrl,
    reposted,
  }
}

export function createAtprotoLoginMessage(
  handle: string,
  currentJwt?: string,
): AtprotoLoginMessage {
  return {
    type: 'ATPROTO_LOGIN',
    handle,
    ...(currentJwt !== undefined ? { currentJwt } : {}),
  }
}

export function createGithubLoginMessage(currentJwt?: string): GithubLoginMessage {
  return {
    type: 'GITHUB_LOGIN',
    ...(currentJwt !== undefined ? { currentJwt } : {}),
  }
}

export function createGetAtprotoSessionMessage(): GetAtprotoSessionMessage {
  return {
    type: 'GET_ATPROTO_SESSION',
  }
}

export function createAtprotoLogoutMessage(userId: string): AtprotoLogoutMessage {
  return {
    type: 'ATPROTO_LOGOUT',
    userId,
  }
}

export function createDisconnectProviderMessage(provider: string): DisconnectProviderMessage {
  return {
    type: 'DISCONNECT_PROVIDER',
    provider,
  }
}

export function createGetProfilesMessage(
  userIds: UserId[],
  mentions: MentionTarget[] = [],
): GetProfilesMessage {
  return {
    type: 'GET_PROFILES',
    userIds,
    mentions,
  }
}

export function createGetMutualsMessage(): GetMutualsMessage {
  return {
    type: 'GET_MUTUALS',
  }
}

export function createSearchBskyActorsMessage(query: string): SearchBskyActorsMessage {
  return {
    type: 'SEARCH_BSKY_ACTORS',
    query,
  }
}

export function createGetGithubMentionCandidatesMessage(): GetGithubMentionCandidatesMessage {
  return {
    type: 'GET_GITHUB_MENTION_CANDIDATES',
  }
}

export function createGetSubscriptionsMessage(): GetSubscriptionsMessage {
  return { type: 'GET_SUBSCRIPTIONS' }
}

export function createResolveSubscriptionIdentitiesMessage(
  targets: SubscriptionIdentityTarget[],
): ResolveSubscriptionIdentitiesMessage {
  return { type: 'RESOLVE_SUBSCRIPTION_IDENTITIES', targets }
}

export function createSetPageSubscriptionMessage(
  pageKey: string,
  subscribed: boolean,
): SetPageSubscriptionMessage {
  return { type: 'SET_PAGE_SUBSCRIPTION', pageKey, subscribed }
}

export function createSetUserSubscriptionMessage(
  targetUserId: string,
  subscribed: boolean,
): SetUserSubscriptionMessage {
  return { type: 'SET_USER_SUBSCRIPTION', targetUserId, subscribed }
}

export function createSetIdentitySubscriptionMessage(
  target: SubscriptionIdentityTarget,
  subscribed: boolean,
): SetIdentitySubscriptionMessage {
  return { type: 'SET_IDENTITY_SUBSCRIPTION', target, subscribed }
}

export function createGetNotesVisibleMessage(): GetNotesVisibleMessage {
  return {
    type: 'GET_NOTES_VISIBLE',
  }
}

export function createSetNotesVisibleMessage(visible: boolean): SetNotesVisibleMessage {
  return {
    type: 'SET_NOTES_VISIBLE',
    visible,
  }
}

export function createLoadAllNotesMessage(withToast?: boolean): LoadAllNotesMessage {
  return {
    type: 'LOAD_ALL_NOTES',
    ...(withToast ? { withToast } : {}),
  }
}

export function createCheckExtensionUpdateMessage(): CheckExtensionUpdateMessage {
  return { type: 'CHECK_EXTENSION_UPDATE' }
}

export function createClaimExtensionUpdateToastMessage(
  version: string,
  status: 'action-required' | 'ready',
): ClaimExtensionUpdateToastMessage {
  return { type: 'CLAIM_EXTENSION_UPDATE_TOAST', version, status }
}

export function createPerformExtensionUpdateActionMessage(): PerformExtensionUpdateActionMessage {
  return { type: 'PERFORM_EXTENSION_UPDATE_ACTION' }
}

export function createExtensionUpdateStateChangedMessage(
  state: ExtensionUpdateState,
): ExtensionUpdateStateChangedMessage {
  return { type: 'EXTENSION_UPDATE_STATE_CHANGED', state }
}

export function createQueryCommentsMessage(noteIds: string[]): QueryCommentsMessage {
  return {
    type: 'QUERY_COMMENTS',
    noteIds,
  }
}

export function createUpsertCommentMessage(noteId: string, content: string): UpsertCommentMessage {
  return {
    type: 'UPSERT_COMMENT',
    noteId,
    content,
  }
}

export function createDeleteCommentMessage(
  commentId: string,
  noteId: string,
): DeleteCommentMessage {
  return {
    type: 'DELETE_COMMENT',
    commentId,
    noteId,
  }
}

export function createQueryNotificationsForNotesMessage(
  noteIds: string[],
): QueryNotificationsForNotesMessage {
  return {
    type: 'QUERY_NOTIFICATIONS_FOR_NOTES',
    noteIds,
  }
}

export function createMarkNotificationsSeenForNoteMessage(
  noteId: string,
): MarkNotificationsSeenForNoteMessage {
  return {
    type: 'MARK_NOTIFICATIONS_SEEN_FOR_NOTE',
    noteId,
  }
}

export function createGetMyPagesOverviewMessage(): GetMyPagesOverviewMessage {
  return {
    type: 'GET_MY_PAGES_OVERVIEW',
  }
}

export function createGetMyNotificationsMessage(): GetMyNotificationsMessage {
  return {
    type: 'GET_MY_NOTIFICATIONS',
  }
}

export function createMarkNotificationSeenMessage(
  notificationId: string,
): MarkNotificationSeenMessage {
  return {
    type: 'MARK_NOTIFICATION_SEEN',
    notificationId,
  }
}

export function createOpenDeepLinkMessage(
  pageUrl: string,
  noteId: string | null,
): OpenDeepLinkMessage {
  return {
    type: 'OPEN_DEEP_LINK',
    pageUrl,
    noteId,
  }
}
