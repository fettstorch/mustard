import { Image } from '@tiptap/extension-image'
import { ResizableNodeView } from '@tiptap/core'
import {
  MAX_IMAGE_WIDTH,
  parseImageWidth,
  serializeImageWidth,
} from '@fettstorch/mustard-notes/shared/image-width'

function escapeMarkdownImageDestination(value: string): string {
  return value.replace(/[\\()<>]/g, '\\$&')
}

function escapeMarkdownImageAlt(value: string): string {
  return value.replace(/[\\[\]]/g, '\\$&')
}

function parseMarkdownImageAlt(value: string): string {
  // marked resolves escaped brackets in token.text but retains escaped
  // backslashes, so finish that last step before storing the node attribute.
  return value.replace(/\\\\/g, '\\')
}

function escapeMarkdownImageTitle(value: string): string {
  return value.replace(/[\\"]/g, '\\$&')
}

export function serializeMarkdownImage(attributes: {
  src?: unknown
  alt?: unknown
  title?: unknown
  width?: unknown
}): string {
  const src = escapeMarkdownImageDestination(String(attributes.src ?? ''))
  const alt = escapeMarkdownImageAlt(String(attributes.alt ?? ''))
  const sizeTitle = serializeImageWidth(attributes.width)
  const title = escapeMarkdownImageTitle(sizeTitle ?? String(attributes.title ?? ''))

  return title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`
}

/** Tiptap's Image node with resize dimensions preserved by Markdown. */
export const ResizableImage = Image.extend({
  parseMarkdown: (token, helpers) => {
    const width = parseImageWidth(token.title)
    return helpers.createNode('image', {
      src: token.href,
      alt: parseMarkdownImageAlt(token.text ?? ''),
      title: width === undefined ? token.title : null,
      width: width ?? null,
    })
  },

  renderMarkdown: (node) => serializeMarkdownImage(node.attrs ?? {}),

  addNodeView() {
    if (!this.options.resize || !this.options.resize.enabled || typeof document === 'undefined') {
      return null
    }

    const { directions, minWidth, minHeight, alwaysPreserveAspectRatio } = this.options.resize

    return ({ node, getPos, HTMLAttributes, editor }) => {
      const image = document.createElement('img')
      const imageAttributes = { ...this.options.HTMLAttributes, ...HTMLAttributes }
      Object.entries(imageAttributes).forEach(([key, value]) => {
        if (value != null && key !== 'width' && key !== 'height') {
          image.setAttribute(key, String(value))
        }
      })
      image.src = String(imageAttributes.src)

      const nodeView = new ResizableNodeView({
        element: image,
        editor,
        node,
        getPos,
        onResize: (width, height) => {
          image.style.width = `${width}px`
          image.style.height = `${height}px`
        },
        onCommit: (width, height) => {
          const pos = getPos()
          if (pos === undefined) return

          editor.chain().setNodeSelection(pos).updateAttributes(this.name, { width, height }).run()
        },
        onUpdate: (updatedNode) => updatedNode.type === node.type,
        options: {
          directions,
          min: { width: minWidth, height: minHeight },
          max: { width: MAX_IMAGE_WIDTH },
          preserveAspectRatio: alwaysPreserveAspectRatio === true,
        },
      })

      const dom = nodeView.dom as HTMLElement
      dom.style.visibility = 'hidden'
      dom.style.pointerEvents = 'none'
      const revealNodeView = () => {
        dom.style.visibility = ''
        dom.style.pointerEvents = ''
      }
      image.onload = revealNodeView
      image.onerror = revealNodeView

      return nodeView
    }
  },
})
