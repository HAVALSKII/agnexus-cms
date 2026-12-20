<script setup lang="ts">
const statistics = [
  {
    label: "Всего материалов",
    value: "—",
    description: "Данные пока не подключены",
    icon: "▤",
  },
  {
    label: "Опубликовано",
    value: "—",
    description: "Данные пока не подключены",
    icon: "↗",
  },
  {
    label: "На проверке",
    value: "—",
    description: "Данные пока не подключены",
    icon: "◷",
  },
  {
    label: "Черновики",
    value: "—",
    description: "Данные пока не подключены",
    icon: "✎",
  },
];
</script>

<template>
  <div class="dashboard">
    <section class="page-intro">
      <div>
        <div class="page-eyebrow">ПАНЕЛЬ УПРАВЛЕНИЯ</div>
        <h2>Добро пожаловать в AG NEXUS CMS</h2>
        <p>Управление содержимым и настройками системы.</p>
      </div>
    </section>

    <section class="statistics-grid">
      <article v-for="item in statistics" :key="item.label" class="stat-card">
        <div class="stat-card__top">
          <span>{{ item.label }}</span>
          <span class="stat-card__icon">{{ item.icon }}</span>
        </div>

        <div class="stat-card__value">{{ item.value }}</div>
        <div class="stat-card__description">{{ item.description }}</div>
      </article>
    </section>

    <section class="dashboard-panel">
      <div class="dashboard-panel__heading">
        <div>
          <h3>Рабочая область</h3>
          <p>Основные разделы системы управления контентом.</p>
        </div>
      </div>

      <div class="dashboard-shortcuts">
        <RouterLink to="/content" class="shortcut">
          <span class="shortcut__icon">▤</span>
          <strong>Контент</strong>
          <span>Управление материалами</span>
          <span class="shortcut__arrow">→</span>
        </RouterLink>

        <RouterLink to="/categories" class="shortcut">
          <span class="shortcut__icon">▦</span>
          <strong>Категории</strong>
          <span>Структура публикаций</span>
          <span class="shortcut__arrow">→</span>
        </RouterLink>

        <RouterLink to="/media" class="shortcut">
          <span class="shortcut__icon">▧</span>
          <strong>Медиафайлы</strong>
          <span>Изображения и файлы</span>
          <span class="shortcut__arrow">→</span>
        </RouterLink>
      </div>
    </section>
  </div>
</template>
