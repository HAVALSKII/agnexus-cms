import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import ContentActionConfirmModal from "./ContentActionConfirmModal.vue";

const defaultProps = {
  modelValue: true,
  title: "Восстановить материал?",
  description: "Материал будет возвращён в черновики.",
  itemTitle: "Демонстрационные новости",
  confirmLabel: "Восстановить",
};

describe("ContentActionConfirmModal", () => {
  it("renders confirmation details", () => {
    const wrapper = mount(ContentActionConfirmModal, {
      props: defaultProps,
      attachTo: document.body,
    });

    expect(document.body.textContent).toContain("Восстановить материал?");
    expect(document.body.textContent).toContain("Демонстрационные новости");

    wrapper.unmount();
  });

  it("emits confirm when the confirmation button is clicked", async () => {
    const wrapper = mount(ContentActionConfirmModal, {
      props: defaultProps,
      attachTo: document.body,
    });

    const buttons = document.body.querySelectorAll("button");
    const confirmButton = Array.from(buttons).find((button) =>
      button.textContent?.includes("Восстановить"),
    );

    expect(confirmButton).toBeDefined();
    confirmButton?.click();

    expect(wrapper.emitted("confirm")).toHaveLength(1);

    wrapper.unmount();
  });

  it("emits update:modelValue false when cancelled", async () => {
    const wrapper = mount(ContentActionConfirmModal, {
      props: defaultProps,
      attachTo: document.body,
    });

    const buttons = document.body.querySelectorAll("button");
    const cancelButton = Array.from(buttons).find(
      (button) => button.textContent?.trim() === "Отмена",
    );

    expect(cancelButton).toBeDefined();
    cancelButton?.click();

    expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);

    wrapper.unmount();
  });

  it("disables closing while loading", () => {
    const wrapper = mount(ContentActionConfirmModal, {
      props: {
        ...defaultProps,
        loading: true,
      },
      attachTo: document.body,
    });

    const cancelButton = Array.from(
      document.body.querySelectorAll("button"),
    ).find((button) => button.textContent?.trim() === "Отмена");

    expect(cancelButton?.disabled).toBe(true);

    wrapper.unmount();
  });
});
