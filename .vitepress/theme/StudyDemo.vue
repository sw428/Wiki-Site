<script setup>
import video from '../media/flashcards-demo.webm?url'
import poster from '../media/flashcards-demo.jpg?url'
</script>

<template>
  <figure class="study-demo">
    <video controls playsinline preload="none" :src="video" :poster="poster" aria-label="瞬時に答えが浮かぶ問題は○、数回めくっても自分の感覚になっていない問題は×を選ぶ操作デモ" aria-describedby="study-demo-caption">
      お使いのブラウザでは動画を再生できません。<a :href="video">デモ動画を開く</a>
    </video>
    <figcaption id="study-demo-caption">操作例：約34秒・音声なし。瞬時に答えが浮かぶ問題は○、数回めくっても自分の感覚になっていない問題は×を選びます。</figcaption>
  </figure>
</template>

<style scoped>
.study-demo { margin: 20px 0; }
video { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; border: 1px solid var(--vp-c-divider); border-radius: 12px; background: var(--vp-c-bg); }
figcaption { margin-top: 8px; color: var(--vp-c-text-2); font-size: 13px; line-height: 1.7; }
</style>
