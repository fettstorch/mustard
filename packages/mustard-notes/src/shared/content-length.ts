const MAX_STORED_CONTENT_LENGTH = 8192

// Match standalone images inserted by the GIF picker, including resized GIFs.
// Keep this in sync with 025_exclude_gifs_from_content_length.sql.
const pickerGif =
  /^!\[\]\(https:\/\/media[0-9]*\.giphy\.com\/media\/[^()\s?]+\.gif(?:\?[^()\s]*)?(?: "mustard:image-width=[0-9]+")?\)(?=\r?$)(?:\r?\n){0,2}/gm

export function measureContent(content: string, limit: number) {
  const characters = content.replace(pickerGif, '').trim().length
  return {
    characters,
    overLimit: characters > limit || content.length > MAX_STORED_CONTENT_LENGTH,
  }
}
