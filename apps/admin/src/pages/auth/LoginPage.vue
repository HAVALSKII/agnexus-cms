<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";

import { useAuthStore } from "../../stores/auth.store";
import { ApiRequestError } from "../../services/api";

const router = useRouter();
const authStore = useAuthStore();

const email = ref("");
const password = ref("");
const error = ref("");

async function handleSubmit() {
  error.value = "";

  if (!email.value.trim()) {
    error.value = "Введите email.";
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
    error.value = "Введите корректный email.";
    return;
  }

  if (password.value.length < 12) {
    error.value = "Пароль должен содержать не менее 12 символов.";
    return;
  }

  if (password.value.length > 128) {
    error.value = "Пароль не должен превышать 128 символов.";
    return;
  }

  try {
    await authStore.login(email.value.trim(), password.value);
    await router.replace("/");
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 401) {
      error.value = "Неверный email или пароль.";
    } else {
      error.value =
        "Не удалось выполнить вход. Проверьте соединение с сервером.";
    }
  }
}
</script>

<template>
  <main class="login-page">
    <section class="login-card">
      <div class="login-brand">
        <div class="login-brand__logo">A</div>

        <div>
          <strong>AG NEXUS</strong>
          <span>CONTENT MANAGEMENT SYSTEM</span>
        </div>
      </div>

      <div class="login-heading">
        <h1>Вход в систему</h1>
        <p>Введите данные своей учётной записи.</p>
      </div>

      <form class="login-form" novalidate @submit.prevent="handleSubmit">
        <label for="email">Email</label>

        <input
          id="email"
          v-model.trim="email"
          type="email"
          autocomplete="username"
          placeholder="name@example.com"
          maxlength="255"
        />

        <label for="password">Пароль</label>

        <input
          id="password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          placeholder="Введите пароль"
          maxlength="128"
        />

        <div v-if="error" class="login-error" role="alert">
          {{ error }}
        </div>

        <button type="submit" :disabled="authStore.loading">
          {{ authStore.loading ? "Выполняется вход..." : "Войти" }}
        </button>
      </form>

      <div class="login-footer">AG NEXUS CMS</div>
    </section>
  </main>
</template>
