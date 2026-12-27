// A first visit in a browser window (web-window.ts): who can get the desktop app, the free way beside the plans, and
// the card a signed-in account with nothing yet is shown, with its one quiet line about sync.
import { expect, test } from "vitest";
import {
  desktopPlatform,
  DOWNLOAD_URL,
  freeWay,
  WEB_ONLY_LINE,
  startCard,
  SYNC_LINE,
  type MacHere,
  type WebWindow,
} from "./web-window.ts";

const APP = (nothingYet: boolean): WebWindow => ({ kind: "app", failed: false, nothingYet });

test("offers setup for desktop Mac and Linux browsers, excluding Android, ChromeOS and iOS", () => {
  expect(desktopPlatform({ platform: "MacIntel", userAgent: "Macintosh", maxTouchPoints: 0 })).toBe("mac");
  expect(desktopPlatform({ userAgentData: { platform: "macOS" }, platform: "MacIntel" })).toBe("mac");
  expect(desktopPlatform({ platform: "Win32", userAgent: "Windows NT 10.0" })).toBeNull();
  expect(desktopPlatform({ platform: "Linux x86_64" })).toBe("linux");
  expect(desktopPlatform({ userAgentData: { platform: "Linux" } })).toBe("linux");
  expect(desktopPlatform({ platform: "Linux armv8l", userAgent: "Linux; Android 14" })).toBeNull();
  expect(desktopPlatform({ platform: "Linux x86_64", userAgent: "X11; CrOS x86_64" })).toBeNull();
  expect(desktopPlatform({ platform: "iPhone" })).toBeNull();
  expect(desktopPlatform({ platform: "iPad" })).toBeNull();
  expect(desktopPlatform({ platform: "MacIntel", userAgent: "Macintosh", maxTouchPoints: 5 })).toBeNull();
  expect(desktopPlatform(undefined)).toBeNull();
});

test("the free way: the download on a Mac, the plain line on any other computer", () => {
  expect(freeWay("mac")).toEqual({
    title: "Run it free on your computer",
    line: "Caveman Code runs on your own subscriptions and keys. No plan needed.",
    action: { label: "Download for Mac", url: DOWNLOAD_URL },
  });
  expect(freeWay(null)).toEqual({
    title: "Run it free on your computer",
    line: WEB_ONLY_LINE,
    action: null,
  });
  expect(WEB_ONLY_LINE).toBe("Use the web app here, or connect a computer running Caveman Code.");
});

test("nothing yet and no Mac: the card has the free way, then Cloud with a plan, and the sync line", () => {
  const none: MacHere = { kind: "none" };
  expect(startCard(APP(true), none, { free: true, platform: "mac" })).toEqual({
    title: "Ways to start",
    rows: [
      {
        id: "free",
        title: "Run it free on your computer",
        line: "Caveman Code runs on your own subscriptions and keys. No plan needed.",
        action: { kind: "download", label: "Download for Mac", url: DOWNLOAD_URL },
      },
      {
        id: "cloud",
        title: "Run it in Cloud",
        line: "Chats in Cloud come with a plan. Connect a repository, then send.",
        action: { kind: "unlock", label: "See plans" },
      },
    ],
    sync: "Turn on sync in the desktop app to see your chats here",
  });
  expect(SYNC_LINE).toBe("Turn on sync in the desktop app to see your chats here");
});

test("on a computer that is not a Mac the free row says so and has nothing to press; a plan is offered only to a Free account", () => {
  const card = startCard(APP(true), { kind: "none" }, { free: false, platform: null })!;
  expect(card.rows[0]).toMatchObject({ id: "free", line: WEB_ONLY_LINE, action: null });
  // Cloud has not said, or the account holds a plan: no plans button.
  expect(card.rows[1]!.action).toBeNull();
  expect(
    startCard(APP(true), { kind: "none" }, { free: null, platform: null })!.rows[1]!.action,
  ).toBeNull();
});

test("a Mac that is not on line is named instead of the download, and the sync line still shows", () => {
  const card = startCard(
    APP(true),
    { kind: "asleep", name: "Studio" },
    { free: true, platform: "mac" },
  )!;
  expect(card.rows[0]).toEqual({
    id: "mac",
    title: "Open Caveman Code on Studio",
    line: "Studio isn't on line. Open Caveman Code there and keep sync on.",
    action: null,
  });
  expect(card.sync).toBe(SYNC_LINE);
});

test("no card once there is a chat, a Mac on line, or no app yet", () => {
  const way = { free: true, platform: "mac" } as const;
  // Synced chats are here: nothing to say about sync, nothing to start.
  expect(startCard(APP(false), { kind: "none" }, way)).toBeNull();
  const place = { kind: "mac", name: "Studio", runtimeId: "r", computerId: "c" } as const;
  for (const mac of [
    { kind: "ask", name: "Studio", place },
    { kind: "waiting", name: "Studio" },
    { kind: "refused", name: "Studio" },
    { kind: "ready", name: "Studio" },
  ] as const)
    expect(startCard(APP(true), mac, way)).toBeNull();
  expect(startCard({ kind: "loading" }, { kind: "none" }, way)).toBeNull();
  expect(startCard({ kind: "signed_out" }, { kind: "none" }, way)).toBeNull();
});
