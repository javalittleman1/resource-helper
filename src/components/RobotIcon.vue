<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 32 });
</script>

<template>
  <svg
    class="rh-robot"
    :width="size"
    :height="size"
    viewBox="0 0 64 64"
    role="img"
    aria-hidden="true"
    focusable="false"
  >
    <g>
      <line x1="32" y1="6" x2="32" y2="15" stroke="#8fb4ff" stroke-width="3" stroke-linecap="round" />
      <circle cx="32" cy="5" r="4" fill="#22d3ee" />
      <rect x="3" y="27" width="6" height="14" rx="3" fill="#5b7cfa" />
      <rect x="55" y="27" width="6" height="14" rx="3" fill="#5b7cfa" />
      <rect x="9" y="14" width="46" height="38" rx="13" fill="#dbe7ff" stroke="#5b7cfa" stroke-width="2.5" />
      <rect x="16" y="23" width="32" height="20" rx="8" fill="#101a2e" />
      <circle class="rh-robot-eye" cx="25" cy="32" r="3.6" fill="#4de3ff" />
      <circle class="rh-robot-eye" cx="39" cy="32" r="3.6" fill="#4de3ff" />
      <circle cx="26.4" cy="30.8" r="1.2" fill="#ffffff" />
      <circle cx="40.4" cy="30.8" r="1.2" fill="#ffffff" />
      <path
        d="M27 38.5c1.6 1.8 3.3 2.6 5 2.6s3.4-.8 5-2.6"
        fill="none"
        stroke="#4de3ff"
        stroke-width="2"
        stroke-linecap="round"
      />
      <rect x="19" y="48" width="26" height="5" rx="2.5" fill="#b7cbf2" />
      <circle cx="14" cy="20" r="2" fill="#22d3ee" />
      <circle cx="50" cy="20" r="2" fill="#22d3ee" />
    </g>
  </svg>
</template>
