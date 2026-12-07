import { PRESENCE_QUERY, PRESENCE_REPLY } from '@fettstorch/mustard-notes/presence'

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  main(ctx) {
    ctx.addEventListener(document, PRESENCE_QUERY, () => {
      document.dispatchEvent(new Event(PRESENCE_REPLY))
    })
    document.dispatchEvent(new Event(PRESENCE_REPLY))
  },
})
