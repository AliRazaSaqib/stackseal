<script setup lang="ts">
import { formatCount } from "~/utils/format";

useSeoMeta({ title: "Home", description: "StackSeal Nuxt example home page." });
</script>

<template>
  <main>
    <h1>StackSeal Nuxt example</h1>
    <p class="muted">{{ formatCount(1200) }} checks, server-rendered.</p>
  </main>
</template>
