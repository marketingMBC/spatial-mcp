import puppeteer, { type Browser, type Page, type KeyInput } from "puppeteer";

const SPATIAL_BASE_URL = "https://www.spatial.io";
const UNITY_CANVAS_ID = "unity-canvas";
const LOAD_TIMEOUT_MS = 30_000;
const STEP_DURATION_MS = 150;

export class SpatialBrowser {
  private browser: Browser | null = null;
  private page: Page | null = null;
  private isLoaded = false;

  async launch(): Promise<void> {
    if (this.browser) return;
    this.browser = await puppeteer.launch({
      headless: false,
      defaultViewport: { width: 1920, height: 1080 },
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--use-gl=egl",
        "--enable-webgl",
        "--autoplay-policy=no-user-gesture-required",
      ],
    });
    const pages = await this.browser.pages();
    this.page = pages[0] ?? (await this.browser.newPage());
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.page = null;
      this.isLoaded = false;
    }
  }

  private ensurePage(): Page {
    if (!this.page) throw new Error("Browser not launched. Call launch() first.");
    return this.page;
  }

  // ── Navigation ──────────────────────────────────────────────

  async navigateToSpace(url: string): Promise<{ success: boolean; title: string; description: string }> {
    const page = this.ensurePage();

    if (!url.startsWith(SPATIAL_BASE_URL)) {
      throw new Error(`URL must start with ${SPATIAL_BASE_URL}`);
    }

    await page.goto(url, { waitUntil: "networkidle2", timeout: LOAD_TIMEOUT_MS });

    // Wait for the Unity canvas to appear (means the 3D engine loaded)
    await page.waitForSelector(`#${UNITY_CANVAS_ID}`, { timeout: LOAD_TIMEOUT_MS });

    // Wait for scene to finish loading (the loading bar disappears)
    await this.waitForSceneLoad();

    this.isLoaded = true;

    return this.getSpaceInfo();
  }

  private async waitForSceneLoad(): Promise<void> {
    const page = this.ensurePage();

    // Poll until loading indicators disappear and canvas becomes visible
    await page.waitForFunction(
      () => {
        const canvas = document.getElementById("unity-canvas") as HTMLCanvasElement | null;
        if (!canvas) return false;
        // Canvas opacity transitions from 0 to 1 when loaded
        const opacity = window.getComputedStyle(canvas).opacity;
        return parseFloat(opacity) > 0.5;
      },
      { timeout: LOAD_TIMEOUT_MS, polling: 1000 }
    );

    // Extra wait for assets to render
    await page.waitForNetworkIdle({ idleTime: 2000, timeout: 15_000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 3000));
  }

  // ── Space Info ──────────────────────────────────────────────

  async getSpaceInfo(): Promise<{ success: boolean; title: string; description: string }> {
    const page = this.ensurePage();

    const info = await page.evaluate(() => {
      // Extract from page meta / DOM
      const titleEl = document.querySelector("h1, [class*='title']");
      const title = titleEl?.textContent?.trim() ?? document.title ?? "Unknown";

      const descEl = document.querySelector("[class*='description'], p");
      const description = descEl?.textContent?.trim() ?? "";

      return { title, description };
    });

    return { success: true, ...info };
  }

  // ── Avatar Movement ─────────────────────────────────────────

  async moveAvatar(
    direction: "forward" | "backward" | "left" | "right",
    steps: number = 5,
    run: boolean = false
  ): Promise<{ success: boolean; direction: string; steps: number }> {
    const page = this.ensurePage();
    if (!this.isLoaded) throw new Error("Space not loaded yet.");

    const keyMap: Record<string, KeyInput> = {
      forward: "w",
      backward: "s",
      left: "a",
      right: "d",
    };

    const key = keyMap[direction];

    // Click canvas first to ensure it has focus
    await this.focusCanvas();

    // Simulate holding the key for movement
    for (let i = 0; i < steps; i++) {
      if (run) {
        await page.keyboard.down("Shift");
      }
      await page.keyboard.down(key);
      await new Promise((r) => setTimeout(r, STEP_DURATION_MS));
      await page.keyboard.up(key);
      if (run) {
        await page.keyboard.up("Shift");
      }
    }

    return { success: true, direction, steps };
  }

  // ── Camera Rotation ─────────────────────────────────────────

  async rotateCamera(
    yawDegrees: number,
    pitchDegrees: number = 0
  ): Promise<{ success: boolean; yaw: number; pitch: number }> {
    const page = this.ensurePage();
    if (!this.isLoaded) throw new Error("Space not loaded yet.");

    await this.focusCanvas();

    // Use pointer lock simulation via mouse movement events on the canvas
    // Spatial uses pointer lock: mouse movement directly controls camera
    // We simulate this by dispatching mousemove events with movementX/Y
    const pixelsPerDegree = 5; // approximate sensitivity

    await page.evaluate(
      (yaw, pitch, ppd) => {
        const canvas = document.getElementById("unity-canvas");
        if (!canvas) return;

        // Request pointer lock to enable FPS-style camera
        // Then dispatch movement events
        const movementX = yaw * ppd;
        const movementY = pitch * ppd;

        // Break into smaller increments for smoother rotation
        const stepsCount = Math.max(Math.abs(yaw), Math.abs(pitch), 1);
        const dx = movementX / stepsCount;
        const dy = movementY / stepsCount;

        for (let i = 0; i < stepsCount; i++) {
          const event = new MouseEvent("mousemove", {
            bubbles: true,
            cancelable: true,
            movementX: dx,
            movementY: dy,
          });
          canvas.dispatchEvent(event);
        }
      },
      yawDegrees,
      pitchDegrees,
      pixelsPerDegree
    );

    return { success: true, yaw: yawDegrees, pitch: pitchDegrees };
  }

  // ── Look in direction ───────────────────────────────────────

  async lookDirection(
    direction: "left" | "right" | "up" | "down",
    degrees: number = 45
  ): Promise<{ success: boolean; direction: string; degrees: number }> {
    const yaw = direction === "left" ? -degrees : direction === "right" ? degrees : 0;
    const pitch = direction === "up" ? -degrees : direction === "down" ? degrees : 0;
    await this.rotateCamera(yaw, pitch);
    return { success: true, direction, degrees };
  }

  // ── Teleport (click on ground) ──────────────────────────────

  async teleport(
    x: number,
    y: number
  ): Promise<{ success: boolean; x: number; y: number }> {
    const page = this.ensurePage();
    if (!this.isLoaded) throw new Error("Space not loaded yet.");

    // Click on the canvas at relative coordinates (0-1 range)
    const viewport = await page.evaluate(() => {
      const canvas = document.getElementById("unity-canvas");
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    });

    if (!viewport) throw new Error("Canvas not found");

    const absX = viewport.left + x * viewport.width;
    const absY = viewport.top + y * viewport.height;

    await page.mouse.click(absX, absY);
    // Wait for teleport animation
    await new Promise((r) => setTimeout(r, 2000));

    return { success: true, x, y };
  }

  // ── Jump ────────────────────────────────────────────────────

  async jump(): Promise<{ success: boolean }> {
    const page = this.ensurePage();
    if (!this.isLoaded) throw new Error("Space not loaded yet.");

    await this.focusCanvas();
    await page.keyboard.press("Space");
    return { success: true };
  }

  // ── Screenshot ──────────────────────────────────────────────

  async screenshot(): Promise<{ success: boolean; imageBase64: string }> {
    const page = this.ensurePage();

    // Capture just the canvas area for cleaner output
    const canvasBox = await page.evaluate(() => {
      const canvas = document.getElementById("unity-canvas");
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    });

    let imageBuffer: Uint8Array;
    if (canvasBox && canvasBox.width > 0) {
      imageBuffer = await page.screenshot({
        type: "jpeg",
        quality: 80,
        clip: canvasBox,
      });
    } else {
      imageBuffer = await page.screenshot({ type: "jpeg", quality: 80 });
    }

    return {
      success: true,
      imageBase64: Buffer.from(imageBuffer).toString("base64"),
    };
  }

  // ── Read visible text/brands ────────────────────────────────

  async readVisibleContent(): Promise<{
    success: boolean;
    imageBase64: string;
    hint: string;
  }> {
    const result = await this.screenshot();
    return {
      ...result,
      hint: "Analyze this screenshot to identify company stands, billboards, screens, and any visible text or logos in the 3D virtual space.",
    };
  }

  // ── Inspect runtime ─────────────────────────────────────────

  async inspectRuntime(): Promise<{
    success: boolean;
    engine: string;
    canvasSize: string;
    spatialFunctions: string[];
    isLoaded: boolean;
  }> {
    const page = this.ensurePage();

    const info = await page.evaluate(() => {
      const canvas = document.getElementById("unity-canvas") as HTMLCanvasElement | null;
      const spatialFuncs = Object.keys(window).filter((k) =>
        k.startsWith("spatial")
      );
      const hasUnity = typeof (window as any).createUnityInstance !== "undefined";

      return {
        engine: hasUnity ? "Unity WebGL" : "Unknown",
        canvasSize: canvas ? `${canvas.width}x${canvas.height}` : "no canvas",
        spatialFunctions: spatialFuncs,
      };
    });

    return { success: true, ...info, isLoaded: this.isLoaded };
  }

  // ── Helpers ─────────────────────────────────────────────────

  private async focusCanvas(): Promise<void> {
    const page = this.ensurePage();
    await page.evaluate(() => {
      const canvas = document.getElementById("unity-canvas");
      if (canvas) {
        canvas.focus();
        canvas.click();
      }
    });
    // Brief pause to let focus register
    await new Promise((r) => setTimeout(r, 300));
    // Press Escape to release pointer lock so we can control via events
    await page.keyboard.press("Escape");
    await new Promise((r) => setTimeout(r, 200));
  }
}
