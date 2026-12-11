import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  computeGlobalLoadingVisible,
  shouldTriggerRouteLoaderForAnchor,
} from "../lib/global-loading.ts";

const ROOT = process.cwd();

function readProjectFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

const BASE_CLICK = {
  href: "/influencers",
  target: null,
  hasDownload: false,
  defaultPrevented: false,
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
};

describe("Global route loader anchor click detection", () => {
  it("triggers for internal admin & public route transitions in both directions", () => {
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/showcase" },
        "http://localhost:3000/login"
      ),
      true
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/influencers" },
        "http://localhost:3000/brands"
      ),
      true
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/brands" },
        "http://localhost:3000/influencers"
      ),
      true
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/outreach" },
        "http://localhost:3000/influencers"
      ),
      true
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/campaigns" },
        "http://localhost:3000/outreach"
      ),
      true
    );
  });

  it("ignores same-route, hash, external, new-tab, download, and modified clicks", () => {
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/influencers" },
        "http://localhost:3000/influencers"
      ),
      false
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "#section" },
        "http://localhost:3000/influencers"
      ),
      false
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/showcase", target: "_blank" },
        "http://localhost:3000/dashboard"
      ),
      false
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/influencers", ctrlKey: true },
        "http://localhost:3000/brands"
      ),
      false
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/influencers", button: 1 },
        "http://localhost:3000/brands"
      ),
      false
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "/influencers", defaultPrevented: true },
        "http://localhost:3000/brands"
      ),
      false
    );
    assert.strictEqual(
      shouldTriggerRouteLoaderForAnchor(
        { ...BASE_CLICK, href: "https://instagram.com/creator" },
        "http://localhost:3000/influencers"
      ),
      false
    );
  });
});

describe("Global loading visibility state machine", () => {
  it("prevents flicker on instant transitions and shows immediately for suspense or operations", () => {
    assert.strictEqual(
      computeGlobalLoadingVisible({
        suspenseCount: 0,
        activeOperationKeys: new Set(),
        isRoutePending: true,
        routeDelayElapsed: false,
      }),
      false
    );

    assert.strictEqual(
      computeGlobalLoadingVisible({
        suspenseCount: 0,
        activeOperationKeys: new Set(),
        isRoutePending: true,
        routeDelayElapsed: true,
      }),
      true
    );

    assert.strictEqual(
      computeGlobalLoadingVisible({
        suspenseCount: 1,
        activeOperationKeys: new Set(),
        isRoutePending: false,
        routeDelayElapsed: false,
      }),
      true
    );

    assert.strictEqual(
      computeGlobalLoadingVisible({
        suspenseCount: 0,
        activeOperationKeys: new Set(["workspace-brand-switch"]),
        isRoutePending: false,
        routeDelayElapsed: false,
      }),
      true
    );

    assert.strictEqual(
      computeGlobalLoadingVisible({
        suspenseCount: 0,
        activeOperationKeys: new Set(),
        isRoutePending: false,
        routeDelayElapsed: false,
      }),
      false
    );
  });
});

describe("Global Lottie loading integration checks", () => {
  it("wires a single GlobalLoadingProvider in RootLayout and SuspenseLoadingBridge in route loaders", () => {
    const rootLayout = readProjectFile("app/layout.tsx");
    const rootLoading = readProjectFile("app/loading.tsx");
    const dashLoading = readProjectFile("app/(dashboard)/loading.tsx");
    const showcaseLoading = readProjectFile("app/showcase/loading.tsx");
    const workspaceProvider = readProjectFile(
      "components/layout/workspace-provider.tsx"
    );
    const loginForm = readProjectFile("app/login/login-form.tsx");
    const overlay = readProjectFile("components/ui/lottie-loader-overlay.tsx");

    assert.ok(rootLayout.includes("GlobalLoadingProvider"));
    assert.ok(rootLoading.includes("SuspenseLoadingBridge"));
    assert.ok(dashLoading.includes("SuspenseLoadingBridge"));
    assert.ok(showcaseLoading.includes("SuspenseLoadingBridge"));
    assert.ok(
      workspaceProvider.includes('useLoadingOperation("workspace-brand-switch"')
    );
    assert.ok(loginForm.includes('useLoadingOperation("auth-login"'));
    assert.ok(overlay.includes("loading.json"));
    assert.ok(overlay.includes("backdrop-blur-md"));
  });
});
