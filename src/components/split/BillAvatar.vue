<script setup lang="ts">
import { UserRound } from '@lucide/vue'
defineProps<{ name: string; index: number }>()
</script>
<template>
  <span
    aria-hidden="true"
    class="bill-avatar"
    :style="{ background: ['#ebd5bd', '#c6dcd2', '#f1cfbf', '#d9d6ee', '#f1dfa8'][index % 5] }"
  >
    {{ Array.from(name.trim())[0]?.toUpperCase() }}<UserRound v-if="!name.trim()" :size="17" />
  </span>
</template>
<style scoped>
.bill-avatar {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  color: #362820;
  font:
    700 15px 'Plus Jakarta Sans Variable',
    sans-serif;
  border-radius: 50%;
  flex: none;
}
</style>
