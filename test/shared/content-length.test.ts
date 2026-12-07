import { describe, expect, it } from 'vitest'
import { measureContent } from '@fettstorch/mustard-notes/shared/content-length'
import { serializeMarkdownImage } from '../../src/ui/content/note-editor/resizable-image'

const limit = 300
const src = 'https://media3.giphy.com/media/reaction/giphy.gif?cid=abc&ct=g'
const gif = serializeMarkdownImage({ src })
const resizedGif = serializeMarkdownImage({ src, width: 240 })

describe('GIFs and the content limit', () => {
  it('accepts a GIF-only reply and counts an added resized GIF as zero', () => {
    expect(measureContent(gif, limit)).toEqual({ characters: 0, overLimit: false })
    const text = 'a'.repeat(limit)
    expect(measureContent(`${gif}\n\n${text}\n\n${resizedGif}`, limit)).toEqual({
      characters: limit,
      overLimit: false,
    })
  })

  it('still rejects too much text with a GIF between paragraphs', () => {
    const content = `${'a'.repeat(150)}\n\n${gif}\n\n${'b'.repeat(149)}`
    expect(measureContent(content, limit)).toEqual({ characters: 301, overLimit: true })
  })

  it('counts ordinary URLs and images outside the Giphy CDN', () => {
    const content = `${src}\n\n![](https://media3.giphy.com.example.org/media/reaction/giphy.gif)`
    expect(measureContent(content, limit).characters).toBe(content.length)
  })

  it('bounds stored content even when it is all GIFs', () => {
    expect(measureContent(`${gif}\n\n`.repeat(130), limit)).toEqual({
      characters: 0,
      overLimit: true,
    })
  })
})
