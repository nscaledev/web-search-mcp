import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { EnhancedContentExtractor } from '../../src/enhanced-content-extractor.js';
import type { SearchResult } from '../../src/types.js';
import { ARTICLE_MARKER, startFixtureServer, silenceConsole, type FixtureServer } from '../helpers/fixture-server.js';

let server: FixtureServer;
let restoreConsole: () => void;
let extractor: EnhancedContentExtractor;

before(async () => {
  restoreConsole = silenceConsole();
  server = await startFixtureServer();
  extractor = new EnhancedContentExtractor();
});

after(async () => {
  await extractor.closeAll();
  await server.close();
  restoreConsole();
});

function result(url: string): SearchResult {
  return {
    title: url,
    url,
    description: '',
    fullContent: '',
    contentPreview: '',
    wordCount: 0,
    timestamp: new Date().toISOString(),
    fetchStatus: 'success',
  };
}

test('extracts the main article text over HTTP and strips scripts and styles', async () => {
  const content = await extractor.extractContent({ url: `${server.baseUrl}/article` });
  assert.match(content, new RegExp(ARTICLE_MARKER));
  assert.doesNotMatch(content, /SCRIPT_MARKER_SHOULD_BE_STRIPPED/);
  assert.doesNotMatch(content, /display: none/);
});

test('truncates to maxContentLength', async () => {
  const content = await extractor.extractContent({ url: `${server.baseUrl}/article`, maxContentLength: 120 });
  assert.equal(content.length, 120);
});

test('surfaces HTTP errors without falling back to a browser', async () => {
  await assert.rejects(extractor.extractContent({ url: `${server.baseUrl}/missing` }), /404/);
});

test('extractContentForResults skips PDFs and reports per-result status', async () => {
  const results = await extractor.extractContentForResults(
    [result(`${server.baseUrl}/paper.pdf`), result(`${server.baseUrl}/article`), result(`${server.baseUrl}/missing`)],
    2,
  );
  assert.equal(results.length, 2);
  assert.ok(results.every((r) => !r.url.endsWith('.pdf')), 'PDF results are skipped');
  const [ok, failed] = results;
  assert.equal(ok.fetchStatus, 'success');
  assert.match(ok.fullContent, new RegExp(ARTICLE_MARKER));
  assert.ok(ok.wordCount > 10);
  assert.equal(failed.fetchStatus, 'error');
  assert.ok(failed.error);
});
