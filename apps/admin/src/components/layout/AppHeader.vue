<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useAuthStore } from "../../stores/auth.store";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const pageTitle = computed(
  () => (route.meta.title as string) || "AG NEXUS CMS",
);

const userInitials = computed(() => {
  const name = authStore.user?.displayName || "SA";

  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
});

async function handleLogout() {
  try {
    await authStore.logout();
  } finally {
    await router.replace("/login");
  }
}
</script>

<template>
  <header class="app-header">
    <div>
      <div class="app-header__breadcrumb">AG NEXUS / ADMIN</div>
      <h1 class="app-header__title">{{ pageTitle }}</h1>
    </div>

    <div class="app-header__actions">
      <div class="app-header__environment">
        <span></span>
        Development
      </div>

      <div class="app-header__user">
        <div class="app-header__avatar">{{ userInitials }}</div>

        <span class="app-header__user-name">
          {{ authStore.user?.displayName }}
        </span>
      </div>

      <button class="app-header__logout" type="button" @click="handleLogout">
        Выйти
      </button>
    </div>
  </header>
</template>
