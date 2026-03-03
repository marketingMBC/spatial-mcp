#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { SpatialBrowser } from "./browser.js";

const spatial = new SpatialBrowser();

const server = new McpServer({
  name: "spatial-mcp",
  version: "0.1.0",
});

// ── Tool: spatial_navigate ─────────────────────────────────────

server.tool(
  "spatial_navigate",
  "Navigate to a Spatial.io space by URL. Launches the browser if needed and waits for the 3D scene to fully load. Returns space title and description.",
  {
    url: z
      .string()
      .url()
      .describe("Full Spatial.io space URL (e.g. https://www.spatial.io/s/Space-Name-abc123)"),
  },
  async ({ url }) => {
    try {
      await spatial.launch();
      const result = await spatial.navigateToSpace(url);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error navigating to space: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_move ─────────────────────────────────────────

server.tool(
  "spatial_move",
  "Move the avatar in a direction within the Spatial.io space. Uses WASD keyboard simulation. Optionally hold Shift to run.",
  {
    direction: z
      .enum(["forward", "backward", "left", "right"])
      .describe("Direction to move the avatar"),
    steps: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(5)
      .describe("Number of movement steps (1-50). Each step is ~150ms of movement."),
    run: z
      .boolean()
      .default(false)
      .describe("Hold Shift to run (faster movement)"),
  },
  async ({ direction, steps, run }) => {
    try {
      const result = await spatial.moveAvatar(direction, steps, run);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error moving avatar: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_look ─────────────────────────────────────────

server.tool(
  "spatial_look",
  "Rotate the camera to look in a direction. Use this to pan around and see different parts of the 3D space.",
  {
    direction: z
      .enum(["left", "right", "up", "down"])
      .describe("Direction to rotate the camera"),
    degrees: z
      .number()
      .min(1)
      .max(180)
      .default(45)
      .describe("Degrees to rotate (1-180)"),
  },
  async ({ direction, degrees }) => {
    try {
      const result = await spatial.lookDirection(direction, degrees);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error rotating camera: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_rotate_camera ────────────────────────────────

server.tool(
  "spatial_rotate_camera",
  "Rotate the camera with precise yaw (horizontal) and pitch (vertical) control in degrees. Positive yaw = right, negative = left. Positive pitch = down, negative = up.",
  {
    yaw: z
      .number()
      .min(-360)
      .max(360)
      .describe("Horizontal rotation in degrees. Positive = right, negative = left."),
    pitch: z
      .number()
      .min(-90)
      .max(90)
      .default(0)
      .describe("Vertical rotation in degrees. Positive = down, negative = up."),
  },
  async ({ yaw, pitch }) => {
    try {
      const result = await spatial.rotateCamera(yaw, pitch);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error rotating camera: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_teleport ─────────────────────────────────────

server.tool(
  "spatial_teleport",
  "Teleport the avatar to a position by clicking on the ground. Coordinates are relative (0-1) where (0.5, 0.5) is the center of the screen. Click on visible ground to teleport there.",
  {
    x: z
      .number()
      .min(0)
      .max(1)
      .describe("Horizontal position (0=left, 0.5=center, 1=right)"),
    y: z
      .number()
      .min(0)
      .max(1)
      .describe("Vertical position (0=top, 0.5=center, 1=bottom). Target the ground area, typically 0.5-0.8."),
  },
  async ({ x, y }) => {
    try {
      const result = await spatial.teleport(x, y);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error teleporting: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_jump ─────────────────────────────────────────

server.tool(
  "spatial_jump",
  "Make the avatar jump. Press Spacebar twice quickly for a double jump.",
  {},
  async () => {
    try {
      const result = await spatial.jump();
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error jumping: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_screenshot ───────────────────────────────────

server.tool(
  "spatial_screenshot",
  "Take a screenshot of the current view in the Spatial.io space. Returns a JPEG image of what the avatar currently sees. Use this to identify stands, screens, logos, and text in the 3D environment.",
  {},
  async () => {
    try {
      const result = await spatial.screenshot();
      return {
        content: [
          {
            type: "image" as const,
            data: result.imageBase64,
            mimeType: "image/jpeg" as const,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error taking screenshot: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_scan_surroundings ────────────────────────────

server.tool(
  "spatial_scan_surroundings",
  "Perform a 360-degree scan of the surroundings by taking screenshots at multiple angles. Returns multiple images showing the full panorama of the space. Useful for identifying all stands and content.",
  {
    angles: z
      .number()
      .int()
      .min(2)
      .max(8)
      .default(4)
      .describe("Number of angles to capture (2-8). 4 = every 90 degrees, 8 = every 45 degrees."),
  },
  async ({ angles }) => {
    try {
      const degreesPerStep = 360 / angles;
      const images: Array<{ type: "image"; data: string; mimeType: "image/jpeg" }> = [];
      const labels: string[] = [];

      for (let i = 0; i < angles; i++) {
        const result = await spatial.screenshot();
        images.push({
          type: "image" as const,
          data: result.imageBase64,
          mimeType: "image/jpeg" as const,
        });
        labels.push(`View ${i + 1}/${angles} (${Math.round(i * degreesPerStep)}°)`);

        if (i < angles - 1) {
          await spatial.rotateCamera(degreesPerStep, 0);
          // Wait for render
          await new Promise((r) => setTimeout(r, 1000));
        }
      }

      return {
        content: [
          {
            type: "text" as const,
            text: `360° scan complete. Captured ${angles} views at ${degreesPerStep}° intervals:\n${labels.join("\n")}`,
          },
          ...images,
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error scanning: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_get_space_info ───────────────────────────────

server.tool(
  "spatial_get_space_info",
  "Get metadata about the current Spatial.io space (title, description, tags, view count).",
  {},
  async () => {
    try {
      const result = await spatial.getSpaceInfo();
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error getting space info: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_inspect_runtime ──────────────────────────────

server.tool(
  "spatial_inspect_runtime",
  "Inspect the Spatial.io runtime environment. Shows engine type, canvas size, available Spatial WebGL functions, and load state. Useful for debugging.",
  {},
  async () => {
    try {
      const result = await spatial.inspectRuntime();
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error inspecting runtime: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Tool: spatial_close ────────────────────────────────────────

server.tool(
  "spatial_close",
  "Close the browser and end the Spatial.io session.",
  {},
  async () => {
    try {
      await spatial.close();
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ success: true, message: "Browser closed." }),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error closing: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ── Start server ───────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Spatial MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
