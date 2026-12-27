// Linux uses the notch feed in its system tray. The menu opens each chat for review.
// Approvals stay in the app, where the full request is visible.
import { Menu, Tray, type MenuItemConstructorOptions } from "electron";
import type { NotchAction } from "./notch.ts";

interface TrayCommands {
  act(action: NotchAction): void;
  capture(): void;
  newChat(): void;
  quit(): void;
}

function chatItems(state: unknown, act: TrayCommands["act"]): MenuItemConstructorOptions[] {
  if (!state || typeof state !== "object" || !("agents" in state) || !Array.isArray(state.agents))
    return [];
  const items: MenuItemConstructorOptions[] = [];
  for (const chat of state.agents.slice(0, 10)) {
    const id: unknown = chat?.id;
    const title: unknown = chat?.title;
    const status: unknown = chat?.status?.label;
    if (
      typeof id !== "string" ||
      !id ||
      id.length > 200 ||
      typeof title !== "string" ||
      typeof status !== "string"
    )
      continue;
    const label = `${status} — ${title}`.replace(/\s+/g, " ").slice(0, 80).replaceAll("&", "&&");
    items.push({ label, click: () => act({ type: "open", id }) });
  }
  return items;
}

export class LinuxTray {
  private tray?: Tray;
  private readonly icon: string;
  private readonly commands: TrayCommands;
  private readonly log: (line: string) => void;

  constructor(icon: string, commands: TrayCommands, log: (line: string) => void) {
    this.icon = icon;
    this.commands = commands;
    this.log = log;
  }

  feed(state: unknown): void {
    if (state == null) {
      this.tray?.destroy();
      delete this.tray;
      return;
    }
    try {
      const { act, newChat, capture, quit } = this.commands;
      const open = () => act({ type: "open" });
      if (!this.tray) {
        this.tray = new Tray(this.icon);
        this.tray.setToolTip("Caveman Code");
        this.tray.on("click", open);
      }
      const chats = chatItems(state, act);
      const menu: MenuItemConstructorOptions[] = [
        { label: "Open Caveman Code", click: open },
        { label: "New Chat", click: newChat },
        { label: "Capture for the Chief…", click: capture },
        { type: "separator" },
        ...chats,
        ...(chats.length ? [{ type: "separator" as const }] : []),
        { label: "Hide Tray Icon", click: () => act({ type: "hide" }) },
        { label: "Quit Caveman Code", click: quit },
      ];
      this.tray.setContextMenu(Menu.buildFromTemplate(menu));
    } catch (error) {
      // The runtime and main window can still be used without a working tray host.
      this.log(`tray: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
