<script setup lang="ts">
import AppSidebar from "../components/layout/AppSidebar.vue";
import AppHeader from "../components/layout/AppHeader.vue";
</script>

<template>
  <div class="admin-layout">
    <AppSidebar />

    <div class="admin-layout__main">
      <AppHeader />

      <main class="admin-layout__content">
        <RouterView />
      </main>
    </div>
  </div>
</template>
