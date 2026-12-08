import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { SearchEngine } from '../../src/search-engine.js';
import type { SearchResult } from '../../src/types.js';
import { DUCKDUCKGO_HTML, silenceConsole } from '../helpers/fixture-server.js';

// The engine's parsers are private; reach them through a loose view rather than widening the class API.
type EngineInternals = {
  tryDuckDuckGoSearch(query: string, numResults: number, timeout: number): Promise<SearchResult[]>;
  parseDuckDuckGoResults(html: string, maxResults: number): SearchResult[];
  assessResultQuality(results: SearchResult[], query: string): number;
};

let restoreConsole: () => void;
const originalGet = axios.get;
const engine = new SearchEngine() as unknown as EngineInternals;

before(() => {
  restoreConsole = silenceConsole();
});

after(() => restoreConsole());

afterEach(() => {
  axios.get = originalGet;
});

test('parses DuckDuckGo HTML and decodes redirect URLs', () => {
  const results = engine.parseDuckDuckGoResults(DUCKDUCKGO_HTML, 10);
  assert.equal(results.length, 3);
  assert.equal(results[0].title, 'Quokka facts and habitat');
  assert.equal(results[0].url, 'https://example.com/quokka-facts');
  assert.match(results[0].description, /small marsupial/);
  assert.equal(results[1].url, 'https://example.org/quokka-diet');
  assert.equal(results[2].description, 'No description available');
});

test('respects the result limit', () => {
  assert.equal(engine.parseDuckDuckGoResults(DUCKDUCKGO_HTML, 2).length, 2);
});

test('DuckDuckGo search goes through axios and parses the response', async () => {
  let requested: { url: string; params?: unknown } | undefined;
  axios.get = (async (url: string, config?: { params?: unknown }) => {
    requested = { url, params: config?.params };
    return { status: 200, data: DUCKDUCKGO_HTML };
  }) as typeof axios.get;

  const results = await engine.tryDuckDuckGoSearch('quokka facts', 5, 1000);
  assert.equal(requested?.url, 'https://html.duckduckgo.com/html/');
  assert.deepEqual(requested?.params, { q: 'quokka facts' });
  assert.equal(results.length, 3);
});

test('DuckDuckGo search failures are reported, not swallowed', async () => {
  axios.get = (async () => {
    throw new Error('boom');
  }) as typeof axios.get;
  await assert.rejects(engine.tryDuckDuckGoSearch('quokka', 5, 1000), /DuckDuckGo search failed/);
});

test('quality score favours results that match the query', () => {
  const results = engine.parseDuckDuckGoResults(DUCKDUCKGO_HTML, 10);
  const relevant = engine.assessResultQuality(results, 'quokka facts');
  const irrelevant = engine.assessResultQuality(results, 'kubernetes autoscaler');
  assert.ok(relevant > irrelevant, `expected ${relevant} > ${irrelevant}`);
  assert.ok(relevant >= 0.3, `relevant results should clear the default threshold, got ${relevant}`);
});
