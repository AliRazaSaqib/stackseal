<script setup lang="ts">
// Deliberate issues: v-html, missing alt, inline colour, Tailwind arbitrary colour.
import { ref } from "vue";
const html = ref("<b>hi</b>");
const logo = "/logo.png";
</script>

<template>
  <main class="text-[#334155]">
    <div v-html="html"></div>
    <img :src="logo" />
    <img :src="logo" alt="" />
    <p style="color: #123456; margin: 0">Hello</p>
  </main>
</template>

<style>
:root { --brand: #42b883; }
.title { color: #2c3e50; }
</style>

<style lang="scss">
$x: red;
</style>
