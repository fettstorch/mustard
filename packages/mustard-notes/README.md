# Mustard Notes Embed

Show existing published Mustard notes and their threads on a webpage. Visitors can move or hide notes until reload, but can't post. If the Mustard extension is active on the page, the embed does nothing.

## Use with a bundler

```js
import { mountMustardNotes } from '@fettstorch/mustard-notes'
import '@fettstorch/mustard-notes/style.css'

mountMustardNotes()?.ready.catch(console.error)
```

By default, the embed loads notes for the current page and picks the install link for the visitor’s browser. No backend settings or query parameters are needed.

To load notes published under a different URL, pass `pageUrl`:

```js
mountMustardNotes({ pageUrl: new URL('/original-page', location.origin).href })?.ready.catch(
  console.error,
)
```

The override changes which notes are fetched. Their anchors still look for elements on the page displaying them.

## Filter or sort before rendering

`loadMustardNotes()` returns an array of published notes without rendering anything. It accepts the same optional `pageUrl` as `mountMustardNotes()`.

```js
import { hasExtension, loadMustardNotes, mountMustardNotes } from '@fettstorch/mustard-notes'
import '@fettstorch/mustard-notes/style.css'

if (!hasExtension()) {
  const notes = await loadMustardNotes()
  await mountMustardNotes({
    notes: notes.toSorted((a, b) => +a.updatedAt - +b.updatedAt).slice(0, 30),
  })?.ready
}
```

This shows up to 30 notes, least recently updated first. The embed uses the array as supplied and only loads threads and profiles for those notes. `notes: []` shows nothing; omitting `notes` loads the page’s notes automatically.

For plain HTML, load the built `dist/style.css` with a stylesheet link and import `mountMustardNotes` from `dist/index.js` in a module script. The options are the same.
