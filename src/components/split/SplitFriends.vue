<template>
  <svg
    aria-hidden="true"
    viewBox="0 0 128 105"
    fill="none"
    stroke="#3b281e"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="2.1"
  >
    <ellipse cx="65" cy="90" rx="52" ry="6" fill="#633413" stroke="none" opacity=".12" />
    <g transform="rotate(-12 37 45)">
      <path fill="#fff8ed" d="M8 63Q11 46 31 45Q52 46 54 69Q27 81 8 63Z" />
      <path fill="#eaa776" d="M34 20C51 20 53 52 35 54C16 56 9 19 34 20Z" />
      <path
        fill="#513427"
        d="M37 26Q31 36 21 35L21 43Q11 44 13 33C6 29 10 19 17 20C16 12 23 9 29 12C34 5 45 8 45 15C56 15 54 31 45 29Z"
      />
      <path d="M32 38v2m10-4v2m-9 7q5 4 8-1" />
    </g>
    <g transform="rotate(12 88 44)">
      <path fill="#674333" d="M62 53Q69 43 67 30C67 5 106 5 107 29Q105 42 114 54Q85 71 62 53Z" />
      <path fill="#e39780" d="M61 68Q63 47 88 46Q106 44 111 65C108 73 68 80 61 68Z" />
      <path fill="#ffd7b4" d="M72 30Q81 31 85 20Q87 30 100 32Q99 52 85 53Q69 52 72 30Z" />
      <path d="M78 35v2m11-2v2m-10 6q4 4 9 0" />
    </g>
    <g class="friend">
      <path fill="#a4c2ad" d="M33 87Q37 65 58 64Q81 63 88 87Q61 99 33 87Z" />
      <path
        fill="#ffcc91"
        d="M40 50C40 27 77 31 75 53C80 50 81 62 74 61C73 77 43 78 43 62C35 63 34 51 40 53Z"
      />
      <path
        fill="#3b281e"
        d="M40 54Q35 41 44 36C47 29 62 30 65 34C74 33 80 43 74 53L69 44Q65 51 50 48L53 44Q46 51 43 51L43 55Z"
      />
      <path d="M49 56v2m15-2v2m-11 6q5 5 10-1M45 84v5m29-5v5" />
      <path stroke="#ca764c" d="M46 62h3m17-1h3" />
    </g>
    <g transform="rotate(11 98 79)">
      <path fill="#fffcf6" d="M84 61H112V93L108 90L104 93L100 90L96 93L92 90L88 93L84 90Z" />
      <path d="M90 69h8m7 0h1m-16 6h6m9 0h1m-16 7h16" stroke-width="1.6" />
    </g>
    <path d="M59 5v12m-6-6h12m49 15v8m-4-4h8M12 74v8m-4-4h8" stroke-width="2" />
  </svg>
</template>
<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .friend {
    animation: hello 320ms cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  @keyframes hello {
    from {
      transform: translateY(5px);
    }
  }
}
</style>
