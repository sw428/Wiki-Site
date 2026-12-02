<script setup>
import SidebarEntry from './SidebarEntry.vue'
defineProps({ items: { type: Array, required: true } })
</script>
<template>
  <div class="chapter-sidebar">

    <SidebarEntry v-for="item in items" :key="item.text || item.link || 'home'" :item="item" />
  </div>
</template>
