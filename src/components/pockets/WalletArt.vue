<template>
  <svg viewBox="0 0 160 130" fill="none" aria-hidden="true" class="wallet-art">
    <ellipse cx="81" cy="115" rx="59" ry="7" fill="#603818" opacity=".12" />
    <g stroke="#40251a" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <g transform="rotate(-9 76 76)">
        <rect x="20" y="36" width="113" height="73" rx="14" fill="#754529" />
        <path d="M30 46h92v27H30z" fill="#3d2719" />
        <g class="notes">
          <g transform="rotate(-13 62 52)">
            <rect x="39" y="15" width="46" height="68" rx="5" fill="#fff6df" />
            <path d="M46 29q6 0 6-7h19q0 7 7 7v36H46z" stroke-width="1.8" />
            <circle cx="62" cy="43" r="9" fill="#f7c981" />
          </g>
          <g transform="rotate(17 87 55)">
            <rect x="64" y="14" width="50" height="66" rx="5" fill="#b6c39f" />
            <path d="M70 29q8 0 8-8h21q0 8 8 8v33H70z" stroke-width="1.8" />
            <circle cx="89" cy="45" r="11" fill="#e2e9cf" />
            <path d="M89 39v12m-4-5h8" stroke-width="2" />
          </g>
        </g>
        <path d="M20 47q0 12 14 12h94q11 0 11 11v34q0 12-12 12H36q-16 0-16-16z" fill="#b36d44" />
        <path
          d="M24 56q2 9 13 9h90q11 0 11 7v29q0 9-10 9H36q-12 0-12-10z"
          fill="#d99360"
          stroke="none"
        />
        <path d="M30 68v31q0 6 7 6h87q6 0 6-6V71" stroke-dasharray="3 5" stroke-width="1.6" />
        <path d="M139 75h-24a11 11 0 0 0 0 22h24q5 0 5-5V80q0-5-5-5Z" fill="#ffdaa3" />
        <circle cx="116" cy="86" r="4" fill="#98572f" />
        <path d="M41 76h17m-17 8h10" opacity=".65" />
      </g>
      <g transform="rotate(12 41 103)">
        <ellipse cx="42" cy="104" rx="17" ry="19" fill="#df933c" />
        <ellipse cx="38" cy="104" rx="16" ry="19" fill="#fcd78a" />
        <path d="M34 112V96h9m-9 8h7" stroke-width="3.5" />
      </g>
      <path d="M133 16v12m-6-6h12M18 25v9m-5-4h10" />
    </g>
  </svg>
</template>
<style scoped>
.wallet-art {
  overflow: visible;
}
@media (prefers-reduced-motion: no-preference) {
  .notes {
    animation: tuck 0.5s var(--ease-out) both;
  }
  @keyframes tuck {
    from {
      transform: translateY(12px) rotate(-4deg);
    }
  }
}
</style>
