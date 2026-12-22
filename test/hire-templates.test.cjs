'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');
const gallery = require('../src/shared/publicHireTemplates.json');
const { GALLERY_TEMPLATE_ROLES, GALLERY_TEMPLATE_PROVIDERS, galleryProviderFor, searchGalleryTemplates, loadGalleryTemplate } = loadTs('src/shared/hireTemplates.ts');

test('gallery bundles all 20 public roles and all three variants', () => {
  assert.equal(GALLERY_TEMPLATE_ROLES.length, 20);
  assert.equal(new Set(GALLERY_TEMPLATE_ROLES.map(r => r.id)).size, 20);
  assert.deepEqual([...GALLERY_TEMPLATE_PROVIDERS], ['codex', 'claude', 'antigravity']);
  for (const role of gallery) {
    for (const provider of GALLERY_TEMPLATE_PROVIDERS) {
      const original = role.variants[provider];
      assert.ok(original, role.id + '/' + provider);
      const result = loadGalleryTemplate(role.id, provider);
      assert.equal(result.ok, true, role.id + '/' + provider + ': ' + result.errors.join('; '));
      assert.equal(result.manifest.provider, provider);
      assert.equal(result.manifest.name, original.name);
      assert.equal(result.manifest.goal, original.goal);
      assert.equal(result.manifest.description, original.description);
      assert.deepEqual(result.manifest.capabilities, original.capabilities);
      assert.equal(result.manifest.model, original.model);
      assert.equal(result.manifest.tokenCap, undefined);
      assert.ok(!result.manifest.commandFlags?.some(f => f === '--max-turns' || f.startsWith('--max-turns=')));
    }
  }
});

test('gallery searches role descriptions and defaults unsupported engines to a real variant', () => {
  assert.equal(searchGalleryTemplates('').length, 20);
  assert.ok(searchGalleryTemplates('QA').some(r => r.id === 'dwight-qa'));
  assert.ok(searchGalleryTemplates('reviewer').some(r => r.id === 'jim-pr-reviewer'));
  assert.equal(searchGalleryTemplates('definitely-not-a-real-role').length, 0);
  assert.equal(galleryProviderFor('antigravity'), 'antigravity');
  assert.equal(galleryProviderFor('opencode'), 'codex');
});

test('invalid template or provider cannot get a manifest and each load is independent', () => {
  for (const [id, provider] of [['unknown', 'codex'], ['pam-docs', 'custom'], ['pam-docs', '__proto__']]) {
    const result = loadGalleryTemplate(id, provider);
    assert.equal(result.ok, false);
    assert.equal(result.manifest, undefined);
  }
  const first = loadGalleryTemplate('pam-docs', 'claude').manifest;
  first.name = 'Changed';
  const second = loadGalleryTemplate('pam-docs', 'claude').manifest;
  assert.equal(second.name, 'Pam');
  assert.ok(gallery[0].variants.claude.tokenCap > 0, 'bundled source remains unchanged');
});
