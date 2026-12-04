<script setup>
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'

const { theme } = useData()
const items = computed(() => theme.value.examItems || [])
</script>

<template>
  <details v-if="items.length" class="exam-menu">
    <summary>資格試験用</summary>
    <ul>
      <li v-for="item in items" :key="item.link">
        <a :href="withBase(item.link)">{{ item.text }}</a>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.exam-menu { margin-top: auto; padding-top: 24px; color: var(--vp-c-text-1); font-size: 14px; }
summary { cursor: pointer; min-height: 44px; padding: 12px 0; font-weight: 600; border-top: 1px solid var(--vp-c-divider); }
ul { margin: 0; padding: 0 0 0 16px; list-style: none; border-left: 1px solid var(--vp-c-divider); }
a { display: block; min-height: 44px; padding: 12px 0; color: var(--vp-c-text-2); line-height: 20px; overflow-wrap: anywhere; }
a:hover { color: var(--vp-c-brand-1); }
summary:focus-visible, a:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
</style>
