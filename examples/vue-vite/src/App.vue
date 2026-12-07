<script setup lang="ts">
import { ref } from "vue";
import { formatCount } from "./lib/format";

// Untrusted text is interpolated ({{ }}), never bound with v-html.
const message = ref(`${formatCount(1200)} checks, rendered as text.`);
</script>

<template>
  <main>
    <h1>StackSeal Vue example</h1>
    <p class="muted">{{ message }}</p>
    <img src="/logo.svg" alt="Example logo" width="64" height="64" />
  </main>
</template>

<style scoped>
h1 {
  color: var(--color-primary);
}
</style>
