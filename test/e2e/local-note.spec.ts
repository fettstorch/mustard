import { expect, test } from './extension.fixture'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const fixtureUrl = 'http://127.0.0.1:4173/page.html'

test.describe('Content script smoke', () => {
  test('injects #mustard-host into a local fixture page', async ({ context }) => {
    const page = await context.newPage()
    await page.goto(fixtureUrl)

    await expect(page.locator('#mustard-host')).toBeAttached({ timeout: 8_000 })
  })

  test('saves a local note and restores it after reload', async ({ context }) => {
    const page = await context.newPage()
    await page.goto(fixtureUrl)
    await expect(page.locator('#mustard-host')).toBeAttached({ timeout: 8_000 })

    // This is the same event path as the real context-menu action. It gives
    // OPEN_NOTE_EDITOR an actual anchor instead of the null anchor from the
    // previous test, which the application correctly refuses to save.
    await page.locator('#content').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 100,
      clientY: 100,
    })

    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent('serviceworker')
    }
    await serviceWorker.evaluate(async (url: string) => {
      const extension = globalThis as typeof globalThis & {
        chrome: {
          tabs: {
            query(queryInfo: { url: string }): Promise<Array<{ id?: number }>>
            sendMessage(tabId: number, message: { type: string }): Promise<void>
          }
        }
      }
      const [tab] = await extension.chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await extension.chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const saveButton = page.locator('[title="Save this note locally"]')
    await expect(saveButton).toBeVisible({ timeout: 8_000 })

    const editor = page.locator('.tiptap[contenteditable="true"]')
    await editor.click()
    await page.keyboard.type('E2E smoke note')
    await saveButton.click()

    await expect(saveButton).not.toBeVisible({ timeout: 5_000 })
    const savedNote = page.locator('.mustard-note').filter({ hasText: 'E2E smoke note' })
    const noteActions = savedNote.locator('.mustard-note-actions')
    const noteDate = savedNote.locator('.mustard-note-date')
    await page.mouse.move(5, 5)
    await expect(noteActions).toHaveCSS('opacity', '0')
    await expect(noteDate).toHaveCSS('width', '0px')
    await expect(noteDate).toHaveCSS('opacity', '0')
    await savedNote.hover()
    await expect(noteActions).toHaveCSS('opacity', '1')
    await expect(noteActions.locator('[title]').last()).toHaveAttribute('title', 'Delete this note')
    await expect(noteDate).not.toHaveCSS('width', '0px')
    await expect(noteDate).toHaveCSS('opacity', '0.5')

    await page.reload()
    await expect(page.locator('#mustard-host')).toBeAttached({ timeout: 8_000 })
    await expect(page.locator('#mustard-host').getByText('E2E smoke note')).toBeVisible({
      timeout: 8_000,
    })
  })

  test('keeps a right-edge editor and saved note inside the viewport', async ({ context }) => {
    const page = await context.newPage()
    await page.setViewportSize({ width: 600, height: 600 })
    await page.goto(fixtureUrl)
    const mustard = page.locator('#mustard-host')
    await expect(mustard).toBeAttached({ timeout: 8_000 })

    await page.locator('body').evaluate((body) => {
      body.insertAdjacentHTML(
        'beforeend',
        '<div id="right-edge-anchor" style="position:fixed;inset:80px 0 auto;height:40px"></div>',
      )
    })
    await page.mouse.click(590, 100, { button: 'right' })

    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) serviceWorker = await context.waitForEvent('serviceworker')
    await serviceWorker.evaluate(async (url: string) => {
      const [tab] = await chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const noteEditor = mustard.locator('.mustard-note-editor')
    const editor = noteEditor.locator('.tiptap[contenteditable="true"]')
    await expect(editor).toBeVisible({ timeout: 8_000 })

    const initialBox = await noteEditor.boundingBox()
    if (!initialBox) throw new Error('Editor has no initial bounding box')
    expect(initialBox.width).toBeGreaterThan(50)
    expect(initialBox.x).toBeGreaterThanOrEqual(8)
    expect(initialBox.x + initialBox.width).toBeLessThanOrEqual(592)

    await editor.click()
    const content = 'This note stays reachable even when its text wraps near the right edge.'
    await page.keyboard.type(content)
    await expect(editor).toContainText(content)

    const grownBox = await noteEditor.boundingBox()
    if (!grownBox) throw new Error('Editor has no grown bounding box')
    // With an anchor at the right edge, the editor wraps rather than growing
    // leftward or extending past the viewport.
    expect(grownBox.x).toBeGreaterThanOrEqual(8)
    expect(grownBox.x + grownBox.width).toBeLessThanOrEqual(592)

    await mustard.getByTitle('Save this note locally').click()
    const savedNote = mustard
      .locator('.mustard-note')
      .filter({ hasText: 'This note stays reachable' })
    await expect(savedNote.locator('.mustard-note-content')).toContainText(content)
    const savedBox = await savedNote.boundingBox()
    if (!savedBox) throw new Error('Saved note has no bounding box')
    expect(savedBox.x).toBeGreaterThanOrEqual(8)
    expect(savedBox.x + savedBox.width).toBeLessThanOrEqual(592)
  })

  test('a long anchor selector does not expand the empty editor', async ({ context }) => {
    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) serviceWorker = await context.waitForEvent('serviceworker')
    await serviceWorker.evaluate(async () => {
      await chrome.storage.local.set({ 'mustard-show-anchor-in-editor': true })
    })

    const page = await context.newPage()
    await page.setViewportSize({ width: 900, height: 600 })
    await page.goto(fixtureUrl)
    const mustard = page.locator('#mustard-host')
    await expect(mustard).toBeAttached({ timeout: 8_000 })

    const anchor = page.locator('#content')
    await anchor.evaluate((element) => {
      element.id = `anchor-${'very-long-selector-'.repeat(20)}`
    })
    await page.locator('[id^="anchor-very-long-selector"]').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 100,
      clientY: 100,
    })

    await serviceWorker.evaluate(async (url: string) => {
      const [tab] = await chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const noteEditor = mustard.locator('.mustard-note-editor')
    const selector = noteEditor.locator('.anchor-row-expandable .anchor-value')
    await expect(selector).toContainText('very-long-selector')
    const sizes = await noteEditor.evaluate((element) => {
      const info = element.querySelector<HTMLElement>('.anchor-info')!
      const withSelector = element.getBoundingClientRect().width
      info.style.display = 'none'
      const withoutSelector = element.getBoundingClientRect().width
      info.style.removeProperty('display')
      return { withSelector, withoutSelector }
    })
    expect(sizes.withSelector).toBeLessThan(600)
    expect(sizes.withSelector).toBeCloseTo(sizes.withoutSelector, 0)
  })

  test('turns typed Markdown link syntax into a saved link', async ({ context }) => {
    await context.route('https://example.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Example</title>' }),
    )

    const page = await context.newPage()
    await page.goto(fixtureUrl)
    const mustard = page.locator('#mustard-host')
    await expect(mustard).toBeAttached({ timeout: 8_000 })
    await page.locator('#content').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 100,
      clientY: 100,
    })

    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) serviceWorker = await context.waitForEvent('serviceworker')
    await serviceWorker.evaluate(async (url: string) => {
      const [tab] = await chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const editor = mustard.locator('.tiptap[contenteditable="true"]')
    await expect(editor).toBeVisible({ timeout: 8_000 })
    await editor.click()
    await page.keyboard.type(
      '[Example docs](https://example.com/docs) and [Google](google.de) and [Escaped](https://example.com/a\\(b\\)) ([Parenthesized](https://example.com/paren)) See:[Colon](google.de/path) ![Not a link](https://example.com/not-image) \\[Literal](https://example.com/literal)',
    )

    const editorLink = editor.getByRole('link', { name: 'Example docs' })
    await expect(editorLink).toHaveAttribute('href', 'https://example.com/docs')
    const bareDomainEditorLink = editor.getByRole('link', { name: 'Google' })
    await expect(bareDomainEditorLink).toHaveAttribute('href', 'https://google.de')
    const escapedEditorLink = editor.getByRole('link', { name: 'Escaped' })
    await expect(escapedEditorLink).toHaveAttribute('href', 'https://example.com/a(b)')
    await expect(editor.getByRole('link', { name: 'Parenthesized' })).toHaveAttribute(
      'href',
      'https://example.com/paren',
    )
    await expect(editor.getByRole('link', { name: 'Colon' })).toHaveAttribute(
      'href',
      'https://google.de/path',
    )
    await expect(editor.getByRole('link', { name: 'Not a link' })).toHaveCount(0)
    await expect(editor.getByRole('link', { name: 'Literal' })).toHaveCount(0)

    await mustard.locator('[title="Save this note locally"]').click()

    const savedLink = mustard.locator('.mustard-note-content').getByRole('link', {
      name: 'Example docs',
    })
    await expect(savedLink).toHaveAttribute('href', 'https://example.com/docs')
    await expect(savedLink).toHaveAttribute('target', '_blank')
    const bareDomainSavedLink = mustard.locator('.mustard-note-content').getByRole('link', {
      name: 'Google',
    })
    await expect(bareDomainSavedLink).toHaveAttribute('href', 'https://google.de')
    const escapedSavedLink = mustard.locator('.mustard-note-content').getByRole('link', {
      name: 'Escaped',
    })
    await expect(escapedSavedLink).toHaveAttribute('href', 'https://example.com/a(b)')
    await expect(
      mustard.locator('.mustard-note-content').getByRole('link', { name: 'Parenthesized' }),
    ).toHaveAttribute('href', 'https://example.com/paren')
    await expect(
      mustard.locator('.mustard-note-content').getByRole('link', { name: 'Colon' }),
    ).toHaveAttribute('href', 'https://google.de/path')
  })

  test('shows a CSP-safe Open Graph thumbnail in the editor and saved note', async ({
    context,
  }) => {
    const png = await readFile(path.resolve('src/assets/icons/mustard_bottle_smile_48.png'))
    await context.route('https://preview.example/**', async (route) => {
      if (route.request().url().endsWith('/og.png')) {
        await route.fulfill({ contentType: 'image/png', body: png })
        return
      }
      await route.fulfill({
        contentType: 'text/html',
        body: [
          '<meta property="og:title" content="A preview title">',
          '<meta property="og:site_name" content="A preview site">',
          '<meta property="og:image" content="https://preview.example/og.png">',
        ].join(''),
      })
    })

    const page = await context.newPage()
    await page.goto(fixtureUrl)
    const mustard = page.locator('#mustard-host')
    await expect(mustard).toBeAttached({ timeout: 8_000 })
    await page.locator('#content').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 100,
      clientY: 100,
    })

    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) serviceWorker = await context.waitForEvent('serviceworker')
    await serviceWorker.evaluate(async (url: string) => {
      const extension = globalThis as typeof globalThis & {
        chrome: {
          tabs: {
            query(queryInfo: { url: string }): Promise<Array<{ id?: number }>>
            sendMessage(tabId: number, message: { type: string }): Promise<void>
          }
        }
      }
      const [tab] = await extension.chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await extension.chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const editor = mustard.locator('.tiptap[contenteditable="true"]')
    const saveButton = mustard.locator('[title="Save this note locally"]')
    await editor.click()
    await page.keyboard.type('preview.example/article')

    const editorPreview = mustard.locator('.mustard-note-editor .mustard-link-preview')
    await expect(editorPreview.getByText('A preview title')).toBeVisible({ timeout: 8_000 })
    await expect(editorPreview.getByText('A preview site')).toBeVisible()
    await expect(editorPreview.locator('img')).toBeVisible()
    await expect(editorPreview).toHaveCSS('height', '72px')
    await expect(editorPreview).toHaveCSS('border-top-width', '0px')
    await expect(editorPreview.locator('.mustard-link-preview-site')).toHaveCount(0)
    await expect(editorPreview.locator('.mustard-link-preview-domain')).toHaveCount(0)

    await saveButton.click()
    const savedPreview = mustard.locator('.mustard-note .mustard-link-preview')
    await expect(savedPreview.getByText('A preview title')).toBeVisible({ timeout: 8_000 })
    await expect(savedPreview.getByText('A preview site')).toBeVisible()
    await expect(savedPreview.locator('img')).toBeVisible()
    await expect(savedPreview).toHaveCSS('height', '72px')
    await expect(savedPreview).toHaveCSS('border-top-width', '0px')
    await expect(savedPreview.locator('.mustard-link-preview-site')).toHaveCount(0)
    await expect(savedPreview.locator('.mustard-link-preview-domain')).toHaveCount(0)

    // A dismissal is an authoring choice, not just a temporary visual hide.
    // Reopen the editor, dismiss an otherwise valid preview, and verify the
    // background does not regenerate it while saving the local note.
    await page.locator('#content').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 120,
      clientY: 120,
    })
    await serviceWorker.evaluate(async (url: string) => {
      const extension = globalThis as typeof globalThis & {
        chrome: {
          tabs: {
            query(queryInfo: { url: string }): Promise<Array<{ id?: number }>>
            sendMessage(tabId: number, message: { type: string }): Promise<void>
          }
        }
      }
      const [tab] = await extension.chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await extension.chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    await expect(saveButton).toBeVisible({ timeout: 8_000 })
    await editor.click()
    await page.keyboard.type('https://preview.example/dismissed')
    await expect(editorPreview.getByText('A preview title')).toBeVisible({ timeout: 8_000 })
    const dismissButton = mustard.getByTitle('Remove link preview')
    await expect(dismissButton).toHaveCSS('top', '4px')
    await expect(dismissButton).toHaveCSS('right', '4px')

    await dismissButton.click()
    await expect(editorPreview).toHaveCount(0)
    await page.waitForTimeout(800)
    await expect(editorPreview).toHaveCount(0)

    await saveButton.click()
    await expect(mustard.locator('.mustard-note .mustard-link-preview')).toHaveCount(1)
  })

  test('uses the first prose link after a code block for a saved preview', async ({ context }) => {
    await context.route('https://preview.example/**', async (route) => {
      await route.fulfill({
        contentType: 'text/html',
        body: '<meta property="og:title" content="Preview after code">',
      })
    })

    const page = await context.newPage()
    await page.goto(fixtureUrl)
    const mustard = page.locator('#mustard-host')
    await expect(mustard).toBeAttached({ timeout: 8_000 })
    await page.locator('#content').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 100,
      clientY: 100,
    })

    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) serviceWorker = await context.waitForEvent('serviceworker')
    await serviceWorker.evaluate(async (url: string) => {
      const [tab] = await chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const editor = mustard.locator('.tiptap[contenteditable="true"]')
    const saveButton = mustard.locator('[title="Save this note locally"]')
    await expect(editor).toBeVisible({ timeout: 8_000 })
    await editor.click()
    await page.keyboard.type('```ts')
    await page.keyboard.press('Space')
    await expect(editor.locator('pre')).toBeVisible()
    await page.keyboard.type('foo.bar')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.type('https://preview.example/after-code')

    const editorPreview = mustard.locator('.mustard-note-editor .mustard-link-preview')
    await expect(editorPreview.getByText('Preview after code')).toBeVisible({ timeout: 8_000 })

    await saveButton.click()
    const savedPreview = mustard.locator('.mustard-note .mustard-link-preview')
    await expect(savedPreview.getByText('Preview after code')).toBeVisible({ timeout: 8_000 })
  })

  test('creates a contained code block after a hard break without losing following text', async ({
    context,
  }) => {
    const page = await context.newPage()
    await page.setViewportSize({ width: 600, height: 600 })
    await page.goto(fixtureUrl)
    const mustard = page.locator('#mustard-host')
    await expect(mustard).toBeAttached({ timeout: 8_000 })

    await page.locator('#content').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 100,
      clientY: 100,
    })

    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent('serviceworker')
    }
    await serviceWorker.evaluate(async (url: string) => {
      const extension = globalThis as typeof globalThis & {
        chrome: {
          tabs: {
            query(queryInfo: { url: string }): Promise<Array<{ id?: number }>>
            sendMessage(tabId: number, message: { type: string }): Promise<void>
          }
        }
      }
      const [tab] = await extension.chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await extension.chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const saveButton = mustard.locator('[title="Save this note locally"]')
    const editor = mustard.locator('.tiptap[contenteditable="true"]')
    await expect(saveButton).toBeVisible({ timeout: 8_000 })
    await editor.click()
    const trailingText = 'trailing text'
    await page.keyboard.type(`Short note ${trailingText}`)
    const caretOffset = 'Short note '.length
    await editor.evaluate((element, offset) => {
      const textNode = element.querySelector('p')?.firstChild
      if (!(textNode instanceof Text)) throw new Error('Editor paragraph has no text node')

      const range = document.createRange()
      range.setStart(textNode, offset)
      range.collapse(true)

      const selection = getSelection()
      if (!selection) throw new Error('Document has no selection')
      selection.removeAllRanges()
      selection.addRange(range)
      document.dispatchEvent(new Event('selectionchange'))
    }, caretOffset)
    expect(await editor.evaluate(() => getSelection()?.anchorOffset)).toBe(caretOffset)
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type('```ts')
    await page.keyboard.press('Space')
    await expect(editor.locator('pre')).toBeVisible()
    await expect(editor.getByText(trailingText, { exact: true })).toBeVisible()
    await page.keyboard.type(
      'const extremelyLongIdentifierThatMustOnlyScrollInsideTheCodeBlock = 1234567890',
    )
    await saveButton.click()

    const savedNote = mustard.locator('.mustard-note').filter({ hasText: 'Short note' })
    await expect(savedNote).toBeVisible()
    await expect(savedNote.getByText(trailingText, { exact: true })).toBeVisible()
    const codeBlock = savedNote.locator('.mustard-note-content pre')
    await expect(codeBlock).toBeVisible()
    const widths = await codeBlock.evaluate((pre) => {
      const content = pre.closest('.mustard-note-content')
      if (!content) throw new Error('Code block is missing its note-content container')
      const note = pre.closest('.mustard-note')
      if (!note) throw new Error('Code block is missing its note container')
      const preRect = pre.getBoundingClientRect()
      const contentRect = content.getBoundingClientRect()
      const noteRect = note.getBoundingClientRect()
      const noteStyle = getComputedStyle(note)
      return {
        preWidth: preRect.width,
        preRight: preRect.right,
        preScrollWidth: pre.scrollWidth,
        contentWidth: contentRect.width,
        contentRight: contentRect.right,
        noteContentRight: noteRect.right - parseFloat(noteStyle.paddingRight),
      }
    })

    expect(widths.preScrollWidth).toBeGreaterThan(widths.preWidth)
    expect(widths.preWidth).toBeLessThanOrEqual(widths.contentWidth)
    expect(widths.preRight).toBeLessThanOrEqual(widths.contentRight)
    expect(widths.preRight).toBeLessThanOrEqual(widths.noteContentRight)
  })

  test('resizes a GIF beyond the former width limit without counting it as text', async ({
    context,
  }) => {
    const png = await readFile(path.resolve('src/assets/icons/mustard_bottle_smile_48.png'))
    await context.route('https://media3.giphy.com/**', (route) =>
      route.fulfill({ contentType: 'image/png', body: png }),
    )

    const page = await context.newPage()
    await page.setViewportSize({ width: 2_600, height: 800 })
    await page.goto(fixtureUrl)
    const mustard = page.locator('#mustard-host')
    await expect(mustard).toBeAttached({ timeout: 8_000 })
    const hostResizeHandle = page.locator('#host-resize-handle')
    await page.locator('body').evaluate((body) => {
      body.insertAdjacentHTML(
        'beforeend',
        '<div class="ProseMirror"><div id="host-resize-handle" data-resize-handle="bottom-right" style="width: 7px"></div></div>',
      )
    })
    await expect(hostResizeHandle).toHaveCSS('width', '7px')
    await page.locator('#content').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 100,
      clientY: 100,
    })

    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) serviceWorker = await context.waitForEvent('serviceworker')
    await serviceWorker.evaluate(async (url: string) => {
      const [tab] = await chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const editor = mustard.locator('.tiptap[contenteditable="true"]')
    await expect(editor).toBeVisible({ timeout: 8_000 })
    await editor.click()
    await page.keyboard.type('https://media3.giphy.com/media/reaction/giphy.gif')
    await page.keyboard.press('Space')

    const image = editor.locator('[data-resize-wrapper] > img')
    const handle = editor.locator('[data-resize-handle="bottom-right"]')
    await expect(image).toBeVisible()
    await expect(image).toHaveClass(/mustard-note-image/)
    await expect(image).toHaveCSS('max-width', '100%')
    await expect(handle).toBeAttached()
    const counter = mustard.locator('.mustard-note-editor .character-count')
    await expect(counter).toHaveText('0/300')

    const initialHandleBox = await handle.boundingBox()
    if (!initialHandleBox) throw new Error('Resize handle has no bounding box')
    await page.mouse.move(
      initialHandleBox.x + initialHandleBox.width / 2,
      initialHandleBox.y + initialHandleBox.height / 2,
    )
    await page.mouse.down()
    await page.mouse.move(initialHandleBox.x - 150, initialHandleBox.y - 75)
    await page.mouse.up()
    await expect(image).toHaveCSS('max-width', 'none')
    await expect(counter).toHaveText('0/300')
    const reducedImageWidth = await image.evaluate(
      (element) => element.getBoundingClientRect().width,
    )

    const handleBox = await handle.boundingBox()
    if (!handleBox) throw new Error('Resize handle has no bounding box after reducing the image')
    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(handleBox.x + 3_000, handleBox.y + 1_500)
    await page.mouse.up()

    const geometry = await image.evaluate((element) => {
      const editor = element.closest('.ProseMirror')
      const wrapper = element.closest('[data-resize-wrapper]')
      if (!editor || !wrapper) throw new Error('Image is missing its resize containers')
      const imageRect = element.getBoundingClientRect()
      const editorRect = editor.getBoundingClientRect()
      const wrapperRect = wrapper.getBoundingClientRect()
      return {
        imageWidth: imageRect.width,
        imageHeight: imageRect.height,
        imageRight: imageRect.right,
        editorWidth: editorRect.width,
        editorRight: editorRect.right,
        wrapperWidth: wrapperRect.width,
        wrapperRight: wrapperRect.right,
      }
    })

    expect(geometry.imageWidth).toBeLessThanOrEqual(geometry.editorWidth)
    expect(geometry.imageWidth).toBeLessThanOrEqual(2_000)
    expect(geometry.imageWidth).toBeGreaterThan(1_900)
    expect(geometry.imageWidth).toBeGreaterThan(reducedImageWidth)
    expect(geometry.imageWidth).toBeGreaterThan(300)
    expect(geometry.imageHeight).toBeCloseTo(geometry.imageWidth, 0)
    expect(geometry.wrapperWidth).toBeLessThanOrEqual(geometry.editorWidth)
    expect(geometry.imageRight).toBeLessThanOrEqual(geometry.editorRight)
    expect(geometry.wrapperRight).toBeLessThanOrEqual(geometry.editorRight)

    const grownImageWidth = geometry.imageWidth
    await mustard.getByTitle('Save this note locally').click()
    const savedNote = mustard.locator('.mustard-note')
    const savedImage = savedNote.locator('.mustard-note-image')
    await expect(savedImage).toBeVisible()
    const savedGeometry = await savedImage.evaluate((element) => {
      const content = element.closest('.mustard-note-content')
      if (!content) throw new Error('Saved image is missing its note content')
      return {
        imageWidth: element.getBoundingClientRect().width,
        imageHeight: element.getBoundingClientRect().height,
        contentWidth: content.getBoundingClientRect().width,
      }
    })

    expect(savedGeometry.imageWidth).toBeCloseTo(geometry.imageWidth, 0)
    expect(savedGeometry.imageHeight).toBeCloseTo(geometry.imageHeight, 0)
    expect(savedGeometry.contentWidth).toBeCloseTo(geometry.editorWidth, 0)

    await page.setViewportSize({ width: 800, height: 800 })
    await expect
      .poll(() => savedImage.evaluate((element) => element.getBoundingClientRect().width))
      .toBeLessThan(grownImageWidth)
    const narrowGeometry = await savedImage.evaluate((element) => {
      const imageRect = element.getBoundingClientRect()
      const noteRect = element.closest('.mustard-note')?.getBoundingClientRect()
      return {
        imageWidth: imageRect.width,
        imageHeight: imageRect.height,
        noteLeft: noteRect?.left ?? -1,
        noteRight: noteRect?.right ?? Number.POSITIVE_INFINITY,
        viewportWidth: window.innerWidth,
      }
    })
    expect(narrowGeometry.imageWidth).toBeLessThan(grownImageWidth)
    expect(narrowGeometry.imageHeight).toBeCloseTo(narrowGeometry.imageWidth, 0)
    expect(narrowGeometry.noteLeft).toBeGreaterThanOrEqual(8)
    expect(narrowGeometry.noteRight).toBeLessThanOrEqual(narrowGeometry.viewportWidth)
  })

  test('keeps a failed editor image visible and interactive', async ({ context }) => {
    await context.route('https://images.example/**', (route) => route.abort())

    const page = await context.newPage()
    await page.goto(fixtureUrl)
    const mustard = page.locator('#mustard-host')
    await expect(mustard).toBeAttached({ timeout: 8_000 })
    await page.locator('#content').dispatchEvent('contextmenu', {
      button: 2,
      clientX: 100,
      clientY: 100,
    })

    let serviceWorker = context.serviceWorkers()[0]
    if (!serviceWorker) serviceWorker = await context.waitForEvent('serviceworker')
    await serviceWorker.evaluate(async (url: string) => {
      const [tab] = await chrome.tabs.query({ url: `${url}*` })
      if (tab?.id === undefined) throw new Error(`No tab found for ${url}`)
      await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_NOTE_EDITOR' })
    }, fixtureUrl)

    const editor = mustard.locator('.tiptap[contenteditable="true"]')
    await expect(editor).toBeVisible({ timeout: 8_000 })
    await editor.click()
    await page.keyboard.type('https://images.example/missing.png')
    await page.keyboard.press('Space')

    const nodeView = editor.locator('[data-resize-container]')
    await expect(nodeView).toBeAttached()
    await expect(nodeView).toHaveCSS('visibility', 'visible')
    await expect(nodeView).toHaveCSS('pointer-events', 'auto')
  })
})
