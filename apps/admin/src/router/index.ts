import { createRouter, createWebHistory } from "vue-router";

import AdminLayout from "../layouts/AdminLayout.vue";
import LoginPage from "../pages/auth/LoginPage.vue";

import DashboardPage from "../pages/DashboardPage.vue";
import ContentPage from "../pages/ContentPage.vue";
import CategoriesPage from "../pages/CategoriesPage.vue";
import TagsPage from "../pages/TagsPage.vue";
import MediaPage from "../pages/MediaPage.vue";
import SettingsPage from "../pages/SettingsPage.vue";
import ContentPreviewPage from "../pages/ContentPreviewPage.vue";

import { useAuthStore } from "../stores/auth.store";

const router = createRouter({
  history: createWebHistory(),

  routes: [
    {
      path: "/login",
      name: "login",
      component: LoginPage,
      meta: {
        guestOnly: true,
      },
    },
    {
      path: "/",
      component: AdminLayout,
      meta: {
        requiresAuth: true,
      },
      children: [
        {
          path: "",
          name: "dashboard",
          component: DashboardPage,
          meta: { title: "Обзор" },
        },
        {
          path: "content",
          name: "content",
          component: ContentPage,
          meta: { title: "Контент" },
        },
        {
          path: "content/:id/preview",
          name: "content-preview",
          component: ContentPreviewPage,
          meta: { title: "Просмотр материала" },
        },
        {
          path: "categories",
          name: "categories",
          component: CategoriesPage,
          meta: { title: "Категории" },
        },
        {
          path: "tags",
          name: "tags",
          component: TagsPage,
          meta: { title: "Теги" },
        },
        {
          path: "media",
          name: "media",
          component: MediaPage,
          meta: { title: "Медиафайлы" },
        },
        {
          path: "settings",
          name: "settings",
          component: SettingsPage,
          meta: { title: "Настройки" },
        },
      ],
    },
    {
      path: "/:pathMatch(.*)*",
      redirect: "/",
    },
  ],
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();

  await authStore.initialize();

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return { name: "login" };
  }

  if (to.meta.guestOnly && authStore.isAuthenticated) {
    return { name: "dashboard" };
  }

  return true;
});

export default router;
