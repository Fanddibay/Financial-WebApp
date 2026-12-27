<script setup lang="ts">
defineProps<{ wide?: boolean }>()
</script>
<template>
  <div class="bill-ticket engraved" :class="{ wide }">
    <div class="bill-art" aria-hidden="true">
      <slot name="art"
        ><svg
          viewBox="0 0 116 99"
          fill="none"
          stroke="#3d2a20"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <ellipse cx="57" cy="89" rx="46" ry="5" fill="#6a4429" opacity=".14" stroke="none" />
          <g transform="rotate(12 64 48)">
            <path d="M41 13h47v63l-6 6-6-5-6 5-6-5-6 5-6-5-6 5-5-5z" fill="#a8bdac" />
            <path d="M36 10h47v63l-6 6-6-5-6 5-6-5-6 5-6-5-6 5-5-5z" fill="#fffaf2" />
            <path d="M44 35h15m10 0h6M44 43h13m12 0h6M44 51h18m7 0h6M44 64h9m12 0h10" />
            <path d="M44 57h31" stroke-dasharray="2 4" />
            <path d="M55 19c-5-4-11 3 3 10 14-8 6-15 0-9z" fill="#e5a58c" />
          </g>
          <g fill="#f2be75">
            <path d="M9 71v10c0 10 38 10 38 0V71" />
            <ellipse cx="28" cy="71" rx="19" ry="7" fill="#ffe0a5" />
            <path d="M9 77c0 10 38 10 38 0M14 76v9m7-7v9m7-8v9m7-10v9m7-11v9" />
            <circle cx="30" cy="56" r="16" />
            <circle cx="27" cy="55" r="16" fill="#ffda9d" />
            <circle cx="27" cy="55" r="11" stroke-width="1.1" />
            <path d="M27 48q0 6 6 7-6 1-6 7-1-6-6-7 5-1 6-7" fill="#734831" />
          </g>
          <path d="M17 17v11m-5-6h10m77 25v14m-6-7h12m-8-37v6m-3-3h6" />
          <circle cx="83" cy="75" r="13" fill="#98b6a8" />
          <path d="m77 75 4 4 8-9" stroke-width="2.8" /></svg
      ></slot>
    </div>
    <div class="bill-figure"><slot /></div>
    <div v-if="$slots.foot" class="ticket-line"><slot name="foot" /></div>
  </div>
</template>

<style scoped>
.bill-ticket {
  --inset: clamp(14px, 4.4vw, 22px);
  background: var(--latte);
  color: #302016;
  border-radius: 23px;
  container-type: inline-size;
  overflow-wrap: anywhere;
}
.wide .bill-art {
  display: none;
}
.wide .bill-figure {
  padding-right: var(--inset);
}
.bill-ticket::before {
  opacity: 0.24;
}
.bill-art {
  width: clamp(78px, 29cqw, 122px);
  position: absolute;
  right: 3%;
  top: 5px;
  pointer-events: none;
  transform: rotate(-3deg);
}
.bill-figure {
  padding: var(--inset);
  min-height: clamp(94px, 29cqw, 118px);
  padding-right: 33%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  font-weight: 600;
  font-size: 13px;
}
.ticket-line {
  position: relative;
  border-top: 1.5px dashed #66473066;
  margin: 0 var(--inset);
  padding-block: 6px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
}
.ticket-line::after,
.ticket-line::before {
  content: '';
  position: absolute;
  width: 14px;
  height: 14px;
  border-radius: 100%;
  top: -8px;
  background: var(--ticket-notch, var(--paper));
}
.ticket-line::before {
  left: calc(-7px - var(--inset));
}
.ticket-line::after {
  right: calc(-7px - var(--inset));
}
</style>
