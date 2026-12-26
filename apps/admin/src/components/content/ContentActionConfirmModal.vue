<script setup lang="ts">
import { onMounted, onUnmounted, watch } from "vue";
import { lockBodyScroll, unlockBodyScroll } from "../../utils/body-scroll-lock";

const props = defineProps<{
  modelValue: boolean;
  title: string;
  description: string;
  itemTitle: string;
  confirmLabel: string;
  loading?: boolean;
  variant?: "default" | "danger";
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  confirm: [];
}>();

function close(): void {
  if (props.loading) return;
  emit("update:modelValue", false);
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") close();
}

let bodyScrollLocked = false;

function syncBodyScrollLock(opened: boolean): void {
  if (opened && !bodyScrollLocked) {
    lockBodyScroll();
    bodyScrollLocked = true;
  } else if (!opened && bodyScrollLocked) {
    unlockBodyScroll();
    bodyScrollLocked = false;
  }
}

watch(
  () => props.modelValue,
  (opened) => {
    syncBodyScrollLock(opened);

    if (opened) {
      window.addEventListener("keydown", handleKeydown);
    } else {
      window.removeEventListener("keydown", handleKeydown);
    }
  },
);

onMounted(() => {
  if (props.modelValue) {
    syncBodyScrollLock(true);
    window.addEventListener("keydown", handleKeydown);
  }
});

onUnmounted(() => {
  syncBodyScrollLock(false);
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="content-confirm">
      <div
        v-if="modelValue"
        class="content-confirm-backdrop"
        @click.self="close"
      >
        <section
          class="content-confirm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="content-confirm-title"
          aria-describedby="content-confirm-description"
        >
          <header class="content-confirm__header">
            <div
              class="content-confirm__icon"
              :class="`is-${variant ?? 'default'}`"
            >
              <svg
                v-if="variant === 'danger'"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M12 3 2.8 19h18.4L12 3Z" />
                <path d="M12 9v4m0 3h.01" />
              </svg>
              <svg v-else viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12a8 8 0 1 0 2.35-5.65L4 9" />
                <path d="M4 4v5h5m3-1v4l3 2" />
              </svg>
            </div>

            <button
              class="content-confirm__close"
              type="button"
              aria-label="Закрыть"
              :disabled="loading"
              @click="close"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </header>

          <div class="content-confirm__body">
            <span class="content-confirm__eyebrow">ПОДТВЕРЖДЕНИЕ ДЕЙСТВИЯ</span>
            <h2 id="content-confirm-title">{{ title }}</h2>
            <p id="content-confirm-description">{{ description }}</p>

            <div class="content-confirm__item">
              <span class="content-confirm__item-label">Материал</span>
              <strong>{{ itemTitle }}</strong>
            </div>
          </div>

          <footer class="content-confirm__footer">
            <button
              class="content-confirm__button content-confirm__button--secondary"
              type="button"
              :disabled="loading"
              @click="close"
            >
              Отмена
            </button>

            <button
              class="content-confirm__button"
              :class="`content-confirm__button--${variant ?? 'primary'}`"
              type="button"
              :disabled="loading"
              @click="emit('confirm')"
            >
              <span v-if="loading" class="content-confirm__spinner" />
              {{ loading ? "Выполнение..." : confirmLabel }}
            </button>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.content-confirm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgb(20 24 36 / 55%);
  backdrop-filter: blur(3px);
}

.content-confirm {
  width: min(440px, 100%);
  overflow: hidden;
  border: 1px solid #e8eaf0;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 24px 80px rgb(15 20 35 / 22%);
}

.content-confirm__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px 24px 0;
}

.content-confirm__icon {
  display: grid;
  width: 43px;
  height: 43px;
  place-items: center;
  border-radius: 11px;
  background: #f0f1fa;
  color: #707ba9;
}

.content-confirm__icon.is-danger {
  background: #fff2f0;
  color: #b65b50;
}

.content-confirm__icon svg {
  width: 21px;
  height: 21px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.content-confirm__close {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border: 1px solid #e9ebf0;
  border-radius: 7px;
  background: #fff;
  color: #858b99;
  cursor: pointer;
}

.content-confirm__close:hover {
  background: #f5f6f9;
  color: #303548;
}

.content-confirm__close:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.content-confirm__close svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}

.content-confirm__body {
  padding: 20px 24px 23px;
}

.content-confirm__eyebrow {
  color: #7882b3;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.1px;
}

.content-confirm__body h2 {
  margin: 8px 0 9px;
  color: #252a38;
  font-size: 19px;
  font-weight: 650;
  letter-spacing: -0.4px;
}

.content-confirm__body > p {
  margin: 0;
  color: #777e8d;
  font-size: 12px;
  line-height: 1.65;
}

.content-confirm__item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 18px;
  padding: 12px 13px;
  border: 1px solid #edf0f4;
  border-radius: 8px;
  background: #fafbfc;
}

.content-confirm__item-label {
  color: #9298a6;
  font-size: 10px;
}

.content-confirm__item strong {
  overflow-wrap: anywhere;
  color: #34384a;
  font-size: 12px;
  font-weight: 650;
}

.content-confirm__footer {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  padding: 15px 24px;
  border-top: 1px solid #edf0f4;
  background: #fcfcfd;
}

.content-confirm__button {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: 7px;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  transition:
    background 0.15s,
    border-color 0.15s;
}

.content-confirm__button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.content-confirm__button--secondary {
  border-color: #e3e6ed;
  background: #fff;
  color: #626a7d;
}

.content-confirm__button--secondary:hover:not(:disabled) {
  background: #f5f6f9;
}

.content-confirm__button--primary {
  background: #30364a;
  color: #fff;
}

.content-confirm__button--primary:hover:not(:disabled) {
  background: #424b68;
}

.content-confirm__button--danger {
  background: #a94d4d;
  color: #fff;
}

.content-confirm__button--danger:hover:not(:disabled) {
  background: #923e3e;
}

.content-confirm__spinner {
  width: 13px;
  height: 13px;
  border: 2px solid rgb(255 255 255 / 35%);
  border-top-color: #fff;
  border-radius: 50%;
  animation: content-confirm-spin 0.7s linear infinite;
}

.content-confirm-enter-active,
.content-confirm-leave-active {
  transition: opacity 0.18s ease;
}

.content-confirm-enter-from,
.content-confirm-leave-to {
  opacity: 0;
}

@keyframes content-confirm-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 480px) {
  .content-confirm-backdrop {
    align-items: flex-end;
    padding: 0;
  }

  .content-confirm {
    width: 100%;
    border-radius: 15px 15px 0 0;
  }

  .content-confirm__footer {
    padding-bottom: max(15px, env(safe-area-inset-bottom));
  }

  .content-confirm__button {
    flex: 1;
  }
}
</style>
