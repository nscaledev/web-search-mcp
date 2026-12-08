/**
 * End-to-end: start the built server (dist/index.js) over stdio and drive it with the real MCP client.
 * This is what catches breakage from @modelcontextprotocol/sdk or zod upgrades: tool registration,
 * JSON Schema generation for the tool inputs, argument validation, and a real tool call.
 * Only the local fixture server is contacted; no search engine or internet access is needed.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ARTICLE_MARKER, startFixtureServer, type FixtureServer } from '../helpers/fixture-server.js';

const serverEntry = fileURLToPath(new URL('../../dist/index.js', import.meta.url));

let fixture: FixtureServer;
let client: Client;

type ToolResult = { isError?: boolean; content: Array<{ type: string; text?: string }> };

function textOf(result: ToolResult): string {
  return result.content.map((c) => c.text ?? '').join('\n');
}

/** Older SDKs reject invalid tool arguments with a JSON-RPC error; newer ones return isError results. */
async function expectToolError(name: string, args: Record<string, unknown>, pattern: RegExp): Promise<void> {
  try {
    const result = (await client.callTool({ name, arguments: args })) as ToolResult;
    assert.equal(result.isError, true, `expected ${name} to fail, got: ${textOf(result)}`);
    assert.match(textOf(result), pattern);
  } catch (error) {
    if (error instanceof assert.AssertionError) throw error;
    assert.match(String(error), pattern);
  }
}

before(async () => {
  assert.ok(existsSync(serverEntry), `missing ${serverEntry}; run "npm run build" first`);
  fixture = await startFixtureServer();
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    env: { ...process.env, BROWSER_FALLBACK_THRESHOLD: '0' } as Record<string, string>,
    stderr: 'ignore',
  });
  client = new Client({ name: 'web-search-mcp-e2e', version: '0.0.0' });
  await client.connect(transport);
  // The server writes log lines to stdout; the client reports them as parse errors. Ignore those.
  transport.onerror = () => {};
});

after(async () => {
  await client?.close();
  await fixture?.close();
});

test('advertises the three tools with usable input schemas', async () => {
  const { tools } = await client.listTools();
  const byName = new Map(tools.map((t) => [t.name, t]));
  assert.deepEqual(
    [...byName.keys()].sort(),
    ['full-web-search', 'get-single-web-page-content', 'get-web-search-summaries'],
  );

  const full = byName.get('full-web-search')!.inputSchema as {
    type: string;
    properties: Record<string, unknown>;
    required?: string[];
  };
  assert.equal(full.type, 'object');
  assert.deepEqual(Object.keys(full.properties).sort(), ['includeContent', 'limit', 'maxContentLength', 'query']);
  assert.ok(full.required?.includes('query'));
  assert.ok(!full.required?.includes('maxContentLength'));

  const summaries = byName.get('get-web-search-summaries')!.inputSchema as { properties: Record<string, unknown>; required?: string[] };
  assert.deepEqual(Object.keys(summaries.properties).sort(), ['limit', 'query']);
  assert.ok(summaries.required?.includes('query'));

  const single = byName.get('get-single-web-page-content')!.inputSchema as { properties: Record<string, unknown>; required?: string[] };
  assert.deepEqual(Object.keys(single.properties).sort(), ['maxContentLength', 'url']);
  assert.ok(single.required?.includes('url'));

  for (const tool of tools) {
    assert.ok(tool.description && tool.description.length > 20, `${tool.name} has a description`);
  }
});

test('get-single-web-page-content fetches and extracts a real page', async () => {
  const url = `${fixture.baseUrl}/article`;
  const result = (await client.callTool({ name: 'get-single-web-page-content', arguments: { url } })) as ToolResult;
  assert.notEqual(result.isError, true, textOf(result));
  const text = textOf(result);
  assert.match(text, new RegExp(`Page Content from: ${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.match(text, new RegExp(ARTICLE_MARKER));
  assert.doesNotMatch(text, /SCRIPT_MARKER_SHOULD_BE_STRIPPED/);
});

test('get-single-web-page-content accepts maxContentLength as a string and truncates', async () => {
  // Stay above 100: the extractor treats shorter content as a bot-detection page.
  const result = (await client.callTool({
    name: 'get-single-web-page-content',
    arguments: { url: `${fixture.baseUrl}/article`, maxContentLength: '150' },
  })) as ToolResult;
  assert.notEqual(result.isError, true, textOf(result));
  assert.match(textOf(result), /\*\*Content Length:\*\* 150 characters/);
});

test('get-single-web-page-content rejects a malformed URL', async () => {
  await expectToolError('get-single-web-page-content', { url: 'not a url' }, /url/i);
});

test('get-single-web-page-content reports an upstream HTTP failure as a tool error', async () => {
  await expectToolError('get-single-web-page-content', { url: `${fixture.baseUrl}/missing` }, /404/);
});

test('search tools validate limit before searching', async () => {
  await expectToolError('full-web-search', { query: 'quokka', limit: 11 }, /limit/i);
  await expectToolError('get-web-search-summaries', { query: 'quokka', limit: 'zero' }, /limit/i);
});

test('search tools require a query', async () => {
  await expectToolError('full-web-search', {}, /query/i);
});
