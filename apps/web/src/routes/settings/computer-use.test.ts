import { button, click, mount } from "./browser.fixture.ts";
import type { ComputerAccess } from "@caveman-app/session-protocol";
import { createElement } from "react";
import { expect, test } from "vitest";
import { RuntimeFixture, type RuntimeContextValue } from "../../state/runtime.tsx";
import { ComputerUseSettings } from "./ComputerUse.tsx";

Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });

const settingsPage = (read: () => ComputerAccess) => {
  const calls: string[] = [];
  const value = {
    client: {
      call: async (method: string) => {
        calls.push(method);
        return read();
      },
    },
    connection: 1,
    settings: { computer_use: true, computer_use_apps: [{ name: "Editor" }] },
  } as unknown as RuntimeContextValue;
  return { calls, view: mount(createElement(RuntimeFixture, { value, children: createElement(ComputerUseSettings) })) };
};

test("Linux checks AT-SPI and window capture separately without requesting the macOS permissions guide", async () => {
  const access: ComputerAccess = { platform: "linux", supported: true, accessibility: "unknown", screen_recording: "denied", blocked: ["Terminal"] };
  const { calls, view } = settingsPage(() => calls.length === 1 ? access : { ...access, accessibility: "granted" });
  const { container, unmount } = await view;
  try {
    expect(container.textContent).toContain("AT-SPI");
    expect(container.textContent).toContain("Unknown");
    expect(container.textContent).toContain("Wayland");
    expect(container.textContent).not.toMatch(/Mac|System Settings|Screen Recording/);
    expect(button(container, "Remove Editor")).toBeDefined();
    expect(container.textContent).toContain("Terminal");
    await click(button(container, "Check again"));
    expect(container.textContent).toContain("Agents can use apps that support AT-SPI.");
    expect(container.textContent).toContain("Unavailable");
    expect(calls).toEqual(["computer.access", "computer.access"]);
  } finally {
    await unmount();
  }
});

test("a runtime from before the platform field retains the Mac permission guide", async () => {
  const { view } = settingsPage(() => ({ supported: true, accessibility: "denied", screen_recording: "denied", blocked: [] }));
  const { container, unmount } = await view;
  try {
    expect(container.textContent).toContain("Screen Recording");
    expect(button(container, "Open System Settings")).toBeDefined();
    expect(container.textContent).not.toContain("AT-SPI");
  } finally {
    await unmount();
  }
});
