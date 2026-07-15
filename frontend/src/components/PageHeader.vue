<template>
  <header class="page-title">
    <div>
      <h1>{{ title }}</h1>
      <p>{{ desc }}</p>
    </div>
    <slot />
  </header>
</template>
<script setup>
defineProps({ title: { type: String, required: true }, desc: { type: String, required: true } })
</script>
