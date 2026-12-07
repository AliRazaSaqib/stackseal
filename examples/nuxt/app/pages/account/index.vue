<script setup lang="ts">
useSeoMeta({ title: "Account", robots: "noindex, nofollow" });
// The API checks the session; this page only renders what the API allows.
const { data, error } = await useFetch("/api/me");
</script>

<template>
  <main>
    <h1>Account</h1>
    <p v-if="error">Please sign in.</p>
    <p v-else>Signed in as {{ data?.user }}</p>
  </main>
</template>
