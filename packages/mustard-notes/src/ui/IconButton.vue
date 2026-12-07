<script setup lang="ts">
import { computed } from 'vue'
import ClickableEl from './ClickableEl.vue'
import xIconUrl from '../assets/icons/close_x_red_48.webp'
import upvoteIconUrl from '../assets/icons/upvote_blue_48.webp'
import eyeOpenIconUrl from '../assets/icons/eye_open_48.webp'
import eyeClosedIconUrl from '../assets/icons/eye_closed_48.webp'
import saveIconUrl from '../assets/icons/save_disk_48.webp'
import trashIconUrl from '../assets/icons/delete_bin_48.webp'
import publishIconUrl from '../assets/icons/publish_arrow_blue_48.webp'
import publishedIconUrl from '../assets/icons/published_cloud_check_48.webp'
import repostIconUrl from '../assets/icons/repost_arrow_blue_120.webp'

const props = defineProps<{
  icon:
    | 'x'
    | 'upvote'
    | 'eye-open'
    | 'eye-closed'
    | 'save'
    | 'trash'
    | 'publish'
    | 'published'
    | 'repost'
  disabled?: boolean
  /** If true, renders as a static indicator without hover/click styles */
  static?: boolean
  title?: string
}>()

const iconUrl = computed(() => {
  if (props.icon === 'x') {
    return xIconUrl
  } else if (props.icon === 'upvote') {
    return upvoteIconUrl
  } else if (props.icon === 'eye-open') {
    return eyeOpenIconUrl
  } else if (props.icon === 'eye-closed') {
    return eyeClosedIconUrl
  } else if (props.icon === 'save') {
    return saveIconUrl
  } else if (props.icon === 'trash') {
    return trashIconUrl
  } else if (props.icon === 'publish') {
    return publishIconUrl
  } else if (props.icon === 'published') {
    return publishedIconUrl
  } else if (props.icon === 'repost') {
    return repostIconUrl
  }
  throw new Error(`Invalid icon: ${props.icon}`)
})
</script>

<template>
  <ClickableEl
    v-if="!static"
    style="padding: 4px"
    :class="{ 'icon-disabled': disabled }"
    :title="title"
  >
    <img :src="iconUrl" width="16" height="16" draggable="false" />
  </ClickableEl>
  <span v-else class="icon-static" style="padding: 4px" :title="title">
    <img :src="iconUrl" width="16" height="16" draggable="false" />
  </span>
</template>

<style scoped>
.icon-disabled {
  opacity: 0.4;
  pointer-events: none;
}

.icon-static {
  display: inline-flex;
  cursor: default;
}
</style>
