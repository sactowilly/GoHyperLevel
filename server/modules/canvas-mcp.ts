import type { Module } from '../core/app.js';
import type { Tool } from './mcp.js';

/**
 * MCP tools for the Canvas – agents (Claude, ChatGPT, the in-app HyperLevel Agent) read and draw on
 * boards. Like every MCP tool they relay onto the REST API (/api/canvas/…), so the key's sub-account,
 * member rights, board sharing and the audit log apply; edits appear live for people watching the board,
 * with an agent cursor named after the key/agent.
 */

const LOC = { location_id: { type: 'string', description: 'Sub-account or project ID (from ghl_list_projects)' } };
const BOARD = { board_id: { type: 'string', description: 'Board ID (from ghl_canvas_list)' } };
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
/** Page of a board in the app (the in-app agent shows it as an "Open" link; `focus` zooms to elements). */
const boardLink = (id: string, focus: string[] = []) => `/app/canvas/${id}${focus.length ? `?focus=${focus.slice(0, 12).map(encodeURIComponent).join('%2C')}` : ''}`;
const RO = { readOnlyHint: true, openWorldHint: false };
const W = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const ELEMENTS_DOC = `Elemente (JSON, coordinates in px; x/y = top-left, y increases downward):
- Shapes: {type:"rect"|"ellipse"|"diamond", x, y, w, h, text?, fill?, stroke?, strokeWidth?, radius?, fontSize?, bold?, color?, sketch?:true (hand-drawn)}
- Sticky note: {type:"sticky", text, fill? (#fff3a3 yellow, #ffc9de pink, #c5e4ff blue, #c3f0c8 green, #e5dbff purple, #ffd8a8 orange)}
- Text: {type:"text", text, fontSize?, bold?, align?:"left"|"center"|"right", w? (wrap width)}
- Arrow/line: {type:"arrow"|"line", from: ref|id, to: ref|id, text? (label), route?:"straight"|"elbow"|"curved", endHead?:"arrow"|"triangle"|"none", strokeStyle?:"dashed"} – stays attached to shapes
- Frame/artboard: {type:"frame", name, preset?:"desktop"|"mobile"|"tablet"|"social-square"|"social-portrait"|"social-landscape"|"story"|"a4"|"slide", w, h} – place contents inside with in: ref|id
- Icon: {type:"icon", icon:"rocket"|"user"|"mail"|"phone"|"calendar-days"|"star"|"target"|"zap"|"lightbulb"|"euro"|"chart-column"|… , w, h, stroke?}
- Table: {type:"table", cells:[["Header 1","Header 2"],["a","b"]], header?:true, w, h}
- Chart: {type:"chart", chart:{kind:"bar"|"line"|"area"|"pie"|"donut", title?, labels:[…], series:[{name, values:[…]}]}, w?, h?}
- Live CRM card: {type:"card", card:{kind:"contact"|"company"|"deal"|"task"|"ticket"|"appointment"|"project"|"report"|"pipeline", id}} (pipeline = the full board with its stages)
- Image: {type:"image", src:"/uploads/…" (from the media library), w, h}
Positioning without coordinates: ref:"a" assigns a name; at:{right_of|left_of|below|above: ref|id, gap?} places an element next to another; in: ref|id places inside a frame; if omitted, new elements are placed to the right of the content (or arranged with layout).`;

const TOOLS: Tool[] = [
  {
    name: 'ghl_canvas_list',
    title: 'List Canvas boards',
    description: 'Lists the Canvas boards (whiteboards and designs) this connection can access in a sub-account, including element count, last update, and current viewers.',
    inputSchema: obj({ ...LOC }, ['location_id']),
    annotations: RO,
    run: async (call, a) => {
      const r = await call.api('GET', '/api/canvas', { location: a.location_id });
      return { boards: (r.boards ?? []).map((b: any) => ({ id: b.id, name: b.name, element_count: b.element_count, updated_at: b.updated_at, updated_by: b.updated_by, access: b.access, watching: b.watching, url: `/app/canvas/${b.id}` })) };
    },
  },
  {
    name: 'ghl_canvas_create',
    title: 'Create a Canvas board',
    description: `Creates a board from scratch, a template (template: mindmap, flowchart, journey, funnel, sales, org, swot, kanban, wireframe, social), Mermaid text, or supplied elements. team_access: edit (default), view, or none (private). ${ELEMENTS_DOC}`,
    inputSchema: obj(
      {
        ...LOC,
        name: { type: 'string' },
        template: { type: 'string', enum: ['mindmap', 'flowchart', 'journey', 'funnel', 'sales', 'org', 'swot', 'kanban', 'wireframe', 'social'] },
        mermaid: { type: 'string', description: 'flowchart/graph, mindmap, or sequenceDiagram' },
        elements: { type: 'array', items: { type: 'object' } },
        team_access: { type: 'string', enum: ['edit', 'view', 'none'] },
      },
      ['location_id', 'name'],
    ),
    annotations: W,
    run: async (call, a) => {
      const { location_id, ...body } = a;
      const b = await call.api('POST', '/api/canvas', { location: location_id, body });
      return { board_id: b.id, name: b.name, element_count: b.element_count, url: b.url, link: boardLink(b.id) };
    },
  },
  {
    name: 'ghl_canvas_get',
    title: 'Read a Canvas board',
    description: 'Reads a board: structured JSON for all elements (id, type, position, text, connections, version), optionally a text outline (frames, contents, arrows from → to) and an SVG image. include: ["json","outline","svg"] (default json+outline).',
    inputSchema: obj({ ...LOC, ...BOARD, include: { type: 'array', items: { type: 'string', enum: ['json', 'outline', 'svg'] } }, svg_max_size: { type: 'integer', description: 'Longest SVG edge in px (default 1600)' } }, ['location_id', 'board_id']),
    annotations: RO,
    run: async (call, a) => {
      const inc: string[] = Array.isArray(a.include) && a.include.length ? a.include : ['json', 'outline'];
      const q = new URLSearchParams({ ...(inc.includes('outline') ? { outline: '1' } : {}), ...(inc.includes('svg') ? { svg: '1', max: String(a.svg_max_size ?? 1600) } : {}) });
      const r = await call.api('GET', `/api/canvas/${encodeURIComponent(a.board_id)}?${q}`, { location: a.location_id });
      const out: Record<string, unknown> = { link: boardLink(r.board.id), board: { id: r.board.id, name: r.board.name, seq: r.seq, access: r.access, element_count: r.board.element_count, updated_at: r.board.updated_at }, viewers: (r.viewers ?? []).map((v: any) => ({ name: v.name, kind: v.kind })) };
      if (inc.includes('json')) out.elements = (r.elements ?? []).map(({ seed: _s, ...e }: any) => e);
      if (inc.includes('outline')) out.outline = r.outline;
      if (inc.includes('svg')) out.svg = r.svg;
      return out;
    },
  },
  {
    name: 'ghl_canvas_add_elements',
    title: 'Draw on Canvas',
    description: `Adds multiple elements at once (up to 1,000). Arrows connect shapes through from/to (ref or id). layout automatically arranges new shapes: {kind:"flow"|"tree"|"mindmap"|"radial"|"grid", direction?:"right"|"down"}. origin {x,y} sets the top-left corner. Returns refs → ids. ${ELEMENTS_DOC}`,
    inputSchema: obj(
      {
        ...LOC,
        ...BOARD,
        elements: { type: 'array', items: { type: 'object' }, minItems: 1 },
        layout: { type: 'object', properties: { kind: { type: 'string', enum: ['flow', 'tree', 'mindmap', 'radial', 'grid'] }, direction: { type: 'string', enum: ['right', 'down', 'left', 'up'] }, gap: { type: 'number' } } },
        origin: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } },
      },
      ['location_id', 'board_id', 'elements'],
    ),
    annotations: W,
    run: async (call, a) => {
      const r = await call.api('POST', `/api/canvas/${encodeURIComponent(a.board_id)}/elements`, { location: a.location_id, body: { elements: a.elements, layout: a.layout, origin: a.origin } });
      return { seq: r.seq, refs: r.refs, created: r.created, errors: r.errors, link: boardLink(a.board_id, r.created ?? []) };
    },
  },
  {
    name: 'ghl_canvas_update_elements',
    title: 'Update Canvas elements',
    description: 'Updates elements: updates: [{id, …fields from creation (x, y, w, h, text, fill, stroke, angle, locked, hidden, z …)}]. Only supplied fields change; null removes a field. base_version (from ghl_canvas_get) reports conflicts; strict=true rejects stale changes instead of overwriting them.',
    inputSchema: obj({ ...LOC, ...BOARD, updates: { type: 'array', items: { type: 'object' }, minItems: 1 }, strict: { type: 'boolean' } }, ['location_id', 'board_id', 'updates']),
    annotations: { ...W, idempotentHint: true },
    run: async (call, a) => {
      const ops = (a.updates as any[]).map(({ id, base_version, ...props }) => ({ op: 'update', id, props, ...(base_version !== undefined ? { baseVersion: base_version } : {}) }));
      const r = await call.api('POST', `/api/canvas/${encodeURIComponent(a.board_id)}/ops`, { location: a.location_id, body: { ops, strict: !!a.strict } });
      return { seq: r.seq, results: r.results, current: r.current };
    },
  },
  {
    name: 'ghl_canvas_delete_elements',
    title: 'Delete Canvas elements',
    description: 'Deletes elements (ids). Deleting a frame also deletes its contents. Undo by restoring a board version.',
    inputSchema: obj({ ...LOC, ...BOARD, ids: { type: 'array', items: { type: 'string' }, minItems: 1 } }, ['location_id', 'board_id', 'ids']),
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    run: async (call, a) => {
      const r = await call.api('POST', `/api/canvas/${encodeURIComponent(a.board_id)}/ops`, { location: a.location_id, body: { ops: (a.ids as string[]).map((id) => ({ op: 'delete', id })) } });
      return { seq: r.seq, results: r.results };
    },
  },
  {
    name: 'ghl_canvas_layout',
    title: 'Arrange Canvas automatically',
    description:
      'Automatically lays out elements with a graph algorithm: kind tree, flow (left→right or direction down), mindmap (topic in the center, branches left/right), radial (rings), or grid. Rearrange existing elements (ids; without ids, all shapes, with arrows determining structure) or draw from nodes [{id, label, shape?: rect|round|ellipse|diamond|sticky|pill, group?}] and edges [{from, to, label?}] (+ groups [{id,title}] → frames, x/y = position).',
    inputSchema: obj(
      {
        ...LOC,
        ...BOARD,
        kind: { type: 'string', enum: ['flow', 'tree', 'mindmap', 'radial', 'grid'] },
        direction: { type: 'string', enum: ['right', 'down', 'left', 'up'] },
        ids: { type: 'array', items: { type: 'string' } },
        nodes: { type: 'array', items: { type: 'object' } },
        edges: { type: 'array', items: { type: 'object' } },
        groups: { type: 'array', items: { type: 'object' } },
        x: { type: 'number' },
        y: { type: 'number' },
        sketch: { type: 'boolean' },
      },
      ['location_id', 'board_id', 'kind'],
    ),
    annotations: W,
    run: async (call, a) => {
      const { location_id, board_id, ...body } = a;
      return call.api('POST', `/api/canvas/${encodeURIComponent(board_id)}/layout`, { location: location_id, body });
    },
  },
  {
    name: 'ghl_canvas_from_mermaid',
    title: 'Draw Mermaid on Canvas',
    description: 'Converts Mermaid text into editable elements: flowchart/graph (TD/LR, shapes [] () {} (()) ([]), arrows --> -.-> ==> with |labels|, subgraph → frame), mindmap (indentation), and sequenceDiagram (participant, ->>, -->>, Note, loop/alt). Without board_id, creates a new board (name).',
    inputSchema: obj({ ...LOC, board_id: { type: 'string' }, mermaid: { type: 'string' }, name: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, sketch: { type: 'boolean' } }, ['location_id', 'mermaid']),
    annotations: W,
    run: async (call, a) => {
      if (!a.board_id) {
        const b = await call.api('POST', '/api/canvas', { location: a.location_id, body: { name: a.name || "Chart", mermaid: a.mermaid } });
        return { board_id: b.id, name: b.name, element_count: b.element_count, url: b.url, link: boardLink(b.id) };
      }
      const r = await call.api('POST', `/api/canvas/${encodeURIComponent(a.board_id)}/mermaid`, { location: a.location_id, body: { source: a.mermaid, x: a.x, y: a.y, sketch: a.sketch } });
      return { board_id: a.board_id, kind: r.kind, created: r.created, seq: r.seq, link: boardLink(a.board_id, r.created ?? []) };
    },
  },
  {
    name: 'ghl_canvas_export',
    title: 'Export Canvas',
    description: 'Exports a board, frame (frame_id), or elements (ids) as PNG, SVG, or PDF to the media library and returns the URL (for example, for social posts, emails, and funnel pages). scale 1–4 (PNG), theme light|dark, background "none" for transparency, pages "frames" = PDF with one page per frame.',
    inputSchema: obj(
      { ...LOC, ...BOARD, format: { type: 'string', enum: ['png', 'svg', 'pdf'] }, frame_id: { type: 'string' }, ids: { type: 'array', items: { type: 'string' } }, scale: { type: 'number' }, theme: { type: 'string', enum: ['light', 'dark'] }, background: { type: 'string' }, pages: { type: 'string', enum: ['single', 'frames'] }, name: { type: 'string' } },
      ['location_id', 'board_id', 'format'],
    ),
    annotations: W,
    run: async (call, a) => {
      const { location_id, board_id, ...body } = a;
      const r = await call.api('POST', `/api/canvas/${encodeURIComponent(board_id)}/export`, { location: location_id, body });
      return { upload_id: r.id, url: r.url, src: r.src, format: r.format, width: r.width, height: r.height, size: r.size };
    },
  },
  {
    name: 'ghl_canvas_comment',
    title: 'Canvas comment',
    description: 'Posts a comment on a board, attached to an element (element_id) or a position (x/y); parent_id replies to a comment. Mention team members in the text with “@First Last” (they receive a notification).',
    inputSchema: obj({ ...LOC, ...BOARD, body: { type: 'string' }, element_id: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, parent_id: { type: 'string' } }, ['location_id', 'board_id', 'body']),
    annotations: W,
    run: async (call, a) => {
      const { location_id, board_id, ...body } = a;
      const r = await call.api('POST', `/api/canvas/${encodeURIComponent(board_id)}/comments`, { location: location_id, body });
      return { comment_id: r.id, element_id: r.element_id, mentions: r.mentions, notified: r.notified };
    },
  },
];

export const canvasMcpModule: Module = {
  name: 'canvas-mcp',
  register(app) {
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...TOOLS];
  },
};

export const CANVAS_TOOLS = TOOLS;
