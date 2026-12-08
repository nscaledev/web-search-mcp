import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanText,
  getWordCount,
  getContentPreview,
  validateUrl,
  sanitizeQuery,
  isPdfUrl,
} from '../../src/utils.js';

test('cleanText collapses whitespace and truncates', () => {
  assert.equal(cleanText('  a \n\n  b\t\tc  '), 'a b c');
  assert.equal(cleanText('abcdef', 3), 'abc');
});

test('getWordCount counts words', () => {
  assert.equal(getWordCount('  one two\nthree  '), 3);
  assert.equal(getWordCount('   '), 0);
});

test('getContentPreview adds an ellipsis only when truncated', () => {
  assert.equal(getContentPreview('short'), 'short');
  assert.equal(getContentPreview('x'.repeat(20), 10), 'x'.repeat(10) + '...');
});

test('validateUrl accepts only http and https', () => {
  assert.equal(validateUrl('https://example.com'), true);
  assert.equal(validateUrl('http://example.com/a?b=c'), true);
  assert.equal(validateUrl('ftp://example.com'), false);
  assert.equal(validateUrl('not a url'), false);
});

test('sanitizeQuery trims and caps length', () => {
  assert.equal(sanitizeQuery('  hello  '), 'hello');
  assert.equal(sanitizeQuery('q'.repeat(2000)).length, 1000);
});

test('isPdfUrl detects PDFs by path, ignoring query strings', () => {
  assert.equal(isPdfUrl('https://example.com/paper.PDF'), true);
  assert.equal(isPdfUrl('https://example.com/paper.pdf?download=1'), true);
  assert.equal(isPdfUrl('https://example.com/pdf-guide'), false);
  assert.equal(isPdfUrl('relative/file.pdf'), true);
});
