<template><span class="pill" :class="color"><slot /></span></template>
<script setup>
defineProps({ color: { type: String, default: 'blue' } })
</script>
