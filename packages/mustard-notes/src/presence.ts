export const PRESENCE_QUERY = 'mustard:presence-query'
export const PRESENCE_REPLY = 'mustard:presence-reply'

/** Checks whether Mustard can run in this document, not whether it is installed somewhere. */
export function hasExtension(): boolean {
  let answered = false
  const acknowledge = () => {
    answered = true
  }
  document.addEventListener(PRESENCE_REPLY, acknowledge)
  try {
    document.dispatchEvent(new Event(PRESENCE_QUERY))
  } finally {
    document.removeEventListener(PRESENCE_REPLY, acknowledge)
  }
  return (
    answered ||
    !!document.documentElement?.hasAttribute('data-mustard-installed') ||
    !!document.getElementById('mustard-host')
  )
}
