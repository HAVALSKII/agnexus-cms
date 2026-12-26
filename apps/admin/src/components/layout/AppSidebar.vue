<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";

import { useAuthStore } from "../../stores/auth.store";

const authStore = useAuthStore();

const navigation = computed(() => {
  const items = [
    { label: "Обзор", path: "/", icon: "◫" },
    { label: "Контент", path: "/content", icon: "▤" },
    { label: "Категории", path: "/categories", icon: "▦" },
    { label: "Теги", path: "/tags", icon: "#" },
    { label: "Медиафайлы", path: "/media", icon: "▧" },
  ];

  if (authStore.hasPermission("settings.read")) {
    items.push({
      label: "Настройки",
      path: "/settings",
      icon: "⚙",
    });
  }

  return items;
});
</script>

<template>
  <aside class="sidebar">
    <div class="sidebar__brand">
      <div class="sidebar__logo">A</div>

      <div class="sidebar__brand-text">
        <strong>AG NEXUS</strong>
        <span>CMS ADMIN</span>
      </div>
    </div>

    <div class="sidebar__section-label">РАБОЧАЯ ОБЛАСТЬ</div>

    <nav class="sidebar__navigation">
      <RouterLink
        v-for="item in navigation"
        :key="item.path"
        :to="item.path"
        class="sidebar__link"
        exact-active-class="sidebar__link--active"
      >
        <span class="sidebar__icon">{{ item.icon }}</span>
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>

    <div class="sidebar__footer">
      <span class="sidebar__status"></span>
      <span>Система готова</span>
    </div>
  </aside>
</template>
