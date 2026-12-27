<script setup lang="ts">
import { ChartNoAxesColumn, Clock3, KeyRound, UserRound } from '@lucide/vue'
const links = [
  { path: '/admin/dashboard', icon: ChartNoAxesColumn, label: 'Licenses' },
  { path: '/admin/add-license', icon: KeyRound, label: 'New key' },
  { path: '/admin/audit-logs', icon: Clock3, label: 'Activity' },
  { path: '/admin/profile', icon: UserRound, label: 'Profile' },
]
</script>

<template>
  <nav class="admin-nav" aria-label="Admin">
    <RouterLink v-for="link in links" :key="link.path" :to="link.path">
      <component :is="link.icon" :size="20" />
      {{ link.label }}
    </RouterLink>
  </nav>
</template>

<style scoped>
.admin-nav {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  flex: none;
  width: min(calc(100% - 24px - 2 * var(--safe-side)), 540px);
  margin: 6px auto max(10px, var(--safe-bottom));
  border: 1px solid var(--line);
  border-radius: 34px;
  background: var(--paper);
  padding: 5px;
  box-shadow: 0 4px 16px #41291710;
}
a {
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  color: var(--muted);
  border-radius: 28px;
  min-height: 54px;
  font-size: 12px;
  font-weight: 600;
  transition: background 0.2s;
}
a[aria-current] {
  color: var(--coffee);
  background: var(--subtle);
}
@media (prefers-reduced-motion: no-preference) {
  a[aria-current] svg {
    animation: activate-icon 0.25s var(--ease-out);
  }
}
[data-keyboard] .admin-nav {
  display: none;
}
</style>
