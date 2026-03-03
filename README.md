# spatial-mcp

MCP Server for navigating and interacting with [Spatial.io](https://www.spatial.io) metaverse environments.

Allows AI assistants (Claude, etc.) to enter Spatial.io 3D spaces, move an avatar, look around, take screenshots, and identify content like company stands, billboards, and screens.

## Tools

| Tool | Description |
|------|-------------|
| `spatial_navigate` | Open a Spatial.io space by URL and wait for it to load |
| `spatial_move` | Move the avatar (forward/backward/left/right) with optional running |
| `spatial_look` | Look in a direction (left/right/up/down) by degrees |
| `spatial_rotate_camera` | Precise camera rotation with yaw and pitch |
| `spatial_teleport` | Teleport by clicking on ground at relative screen coordinates |
| `spatial_jump` | Make the avatar jump |
| `spatial_screenshot` | Capture current view as JPEG |
| `spatial_scan_surroundings` | 360-degree panoramic scan with multiple screenshots |
| `spatial_get_space_info` | Get space metadata (title, description) |
| `spatial_inspect_runtime` | Debug info about the Unity WebGL runtime |
| `spatial_close` | Close browser and end session |

## Setup

```bash
npm install
npm run build
```

## Configuration

Add to your Claude Code MCP settings (`~/.claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "spatial": {
      "command": "node",
      "args": ["/absolute/path/to/spatial-mcp/dist/index.js"]
    }
  }
}
```

## Usage Example

Once configured, you can ask Claude:

> "Navigate to https://www.spatial.io/s/My-Space-abc123 and tell me what companies have stands there"

Claude will use the MCP tools to:
1. `spatial_navigate` - Open the space
2. `spatial_scan_surroundings` - Take a 360-degree panoramic scan
3. Analyze the screenshots to identify companies, logos, and text
4. `spatial_move` + `spatial_screenshot` - Walk closer to stands for detail
5. Report findings

## Architecture

```
Claude <-> MCP Server (Node.js/TypeScript) <-> Puppeteer <-> Spatial.io (Unity WebGL)
```

The MCP server launches a Chromium browser via Puppeteer, navigates to Spatial.io spaces, and controls the avatar by dispatching keyboard/mouse events to the Unity WebGL canvas.

## Requirements

- Node.js 18+
- Chromium (auto-downloaded by Puppeteer)
- WebGL-capable GPU (or software rendering with `--use-gl=swiftshader`)

## Limitations

- Camera rotation uses simulated mouse events; sensitivity may vary
- Cannot read 3D object data directly (relies on visual screenshot analysis)
- Pointer lock behavior may require tuning per environment
- Spatial.io must be accessible (no auth/login required for public spaces)

## License

MIT
