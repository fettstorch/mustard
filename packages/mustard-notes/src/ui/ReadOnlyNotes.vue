<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, reactive, ref } from 'vue'
import {
  calculateAnchorPosition,
  calculateOverlayPositionStyle,
  rebaseOverlayDragOffset,
} from './anchor-utils'
import type { MustardState } from './mustard-state'
import MustardNote from './note/MustardNote.vue'
import { useVideoNoteVisibility } from './video-note-visibility'

const state = inject<MustardState>('mustardState')!
const tick = ref(0)
type Offset = { x: number; y: number }
const zeroOffset: Offset = { x: 0, y: 0 }
const dragOffsets = reactive(new Map<string, Offset>())
const features = { publish: false, repost: false }
const { isNoteTimeframeActive } = useVideoNoteVisibility({
  getNotes: () => state.notes,
  getRetriggerTick: () => tick.value + state.domTick,
})

const positionedNotes = computed(() => {
  void (tick.value + state.domTick)
  const width = window.innerWidth
  const entries = []
  for (const note of state.notes) {
    const id = note.id
    if (!id || state.hiddenNoteIds[id]) continue
    if (!isNoteTimeframeActive(note) && !state.expandedCommentNoteIds[id]) continue
    const anchor = calculateAnchorPosition(note.anchorData)
    if (!anchor) continue
    const dragOffset = rebaseOverlayDragOffset(anchor.x, dragOffsets.get(id) ?? zeroOffset, width)
    const style = calculateOverlayPositionStyle(
      { x: anchor.x + dragOffset.x, y: anchor.y + dragOffset.y },
      width,
    )
    entries.push({ id, note, anchorX: anchor.x, dragOffset, style })
  }
  return entries
})

function moveNote(id: string, anchorX: number, offset: Offset) {
  dragOffsets.set(id, rebaseOverlayDragOffset(anchorX, offset, window.innerWidth))
}

function hideNote(id: string) {
  state.hiddenNoteIds[id] = true
  delete state.expandedCommentNoteIds[id]
  dragOffsets.delete(id)
}

function reposition() {
  tick.value++
}

function closeThreads(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) {
    state.expandedCommentNoteIds = {}
  }
}

onMounted(() => {
  window.addEventListener('resize', reposition)
  window.addEventListener('scroll', reposition, true)
  document.addEventListener('keydown', closeThreads)
})
onUnmounted(() => {
  window.removeEventListener('resize', reposition)
  window.removeEventListener('scroll', reposition, true)
  document.removeEventListener('keydown', closeThreads)
})
</script>

<template>
  <div class="mustard-root">
    <MustardNote
      v-for="{ id, note, anchorX, dragOffset, style } in positionedNotes"
      :key="id"
      :note="note"
      :style="style"
      :drag-offset="dragOffset"
      :enabled-features="features"
      class="mustard-positioned"
      @drag="(offset) => moveNote(id, anchorX, offset)"
      @pressed-hide="hideNote(id)"
    />
  </div>
</template>
