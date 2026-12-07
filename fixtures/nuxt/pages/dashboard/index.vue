<script setup lang="ts">
// Deliberately private but indexable: no noindex, no robots Disallow.
const data = await $fetch("/api/stats");
</script>
<template><pre>{{ data }}</pre></template>
