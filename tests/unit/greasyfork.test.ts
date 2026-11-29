import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decodeHtmlEntities,
  extractScriptId,
  parseForm,
} from '../../scripts/lib/greasyfork.mjs';

const HTML = `
<html><body>
  <form action="/en/scripts" method="post" class="new_script">
    <input type="hidden" name="authenticity_token" value="token&amp;value" />
    <input type="text" name="script[name]" value="" />
    <input type="text" name="script[description]" value="" />
    <textarea name="script[code]"></textarea>
    <input type="submit" value="Create" />
  </form>
  <form action="/en/scripts/42/versions" method="post">
    <input type="hidden" name="authenticity_token" value="second" />
    <textarea name="script_version[code]"></textarea>
  </form>
</body></html>`;

test('parseForm finds the form with the requested field', () => {
  const form = parseForm(HTML, 'script[code]');
  assert.equal(form.action, '/en/scripts');
  assert.equal(form.fields.get('authenticity_token'), 'token&value');
  assert.equal(form.fields.get('script[name]'), '');
});

test('parseForm can pick the version form', () => {
  const form = parseForm(HTML, 'script_version[code]');
  assert.equal(form.action, '/en/scripts/42/versions');
  assert.equal(form.fields.get('authenticity_token'), 'second');
});

test('parseForm throws for a missing form', () => {
  assert.throws(() => parseForm(HTML, 'script[missing]'), /No form containing/);
});

test('decodeHtmlEntities decodes common entities', () => {
  assert.equal(decodeHtmlEntities('a &amp; b &lt;c&gt; &#39;d&#x27;'), "a & b <c> 'd'");
});

test('extractScriptId reads ids from Greasyfork URLs and HTML', () => {
  assert.equal(extractScriptId('https://greasyfork.org/en/scripts/123456-resource-helper'), '123456');
  assert.equal(extractScriptId('https://greasyfork.org/en/scripts/9'), '9');
  assert.equal(extractScriptId('<a href="/en/scripts/777-slug">x</a>'), '777');
  assert.equal(extractScriptId('https://greasyfork.org/en/users/1'), '');
});
