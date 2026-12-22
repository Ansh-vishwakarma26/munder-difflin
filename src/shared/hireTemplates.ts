/** Public MIT Agent Gallery data, bundled from the repository's
 * docs/hires/manifests-data.js (20 roles, 60 provider variants).
 * Attribution: Agent Gallery / Chaitanya Giri. See LICENSE and docs/hires/README.md.
 * Data only: every selection goes through the same hire validator and review
 * queue as a downloaded .hire.json. No network fetch, tools or agent start.
 */
import gallery from './publicHireTemplates.json';
import { validateHireManifest, type HireValidation } from './hire';

export const GALLERY_TEMPLATE_PROVIDERS = ['codex', 'claude', 'antigravity'] as const;
export type GalleryTemplateProvider = (typeof GALLERY_TEMPLATE_PROVIDERS)[number];

export const GALLERY_TEMPLATE_ROLES = gallery.map(({ id, name, description }) => ({ id, name, description }));

export function galleryProviderFor(provider: string): GalleryTemplateProvider {
  return GALLERY_TEMPLATE_PROVIDERS.find((p) => p === provider) ?? 'codex';
}

export function searchGalleryTemplates(query: string) {
  const q = query.trim().toLowerCase();
  return GALLERY_TEMPLATE_ROLES.filter((r) => !q || `${r.id} ${r.name} ${r.description}`.toLowerCase().includes(q));
}

/** Preserve the public role, capabilities and model suggestion, but don't
 * add the gallery's optional legacy token caps or max-turns flags to a new
 * agent. User/provider limits and the normal review flow remain untouched. */
export function loadGalleryTemplate(id: string, provider: string): HireValidation {
  const role = gallery.find((r) => r.id === id);
  const validProvider = GALLERY_TEMPLATE_PROVIDERS.find((p) => p === provider);
  if (!role || !validProvider) return { ok: false, errors: ['Unknown agent template or provider.'] };
  const result = validateHireManifest(role.variants[validProvider]);
  if (!result.ok || !result.manifest) return result;
  const manifest = { ...result.manifest };
  delete manifest.tokenCap;
  const commandFlags = manifest.commandFlags;
  delete manifest.commandFlags;
  const flags: string[] = [];
  for (let i = 0; i < (commandFlags?.length ?? 0); i++) {
    const flag = commandFlags?.[i];
    if (!flag) continue;
    if (flag === '--max-turns') { i++; continue; }
    if (flag.startsWith('--max-turns=')) continue;
    flags.push(flag);
  }
  return { ...result, manifest: { ...manifest, ...(flags.length ? { commandFlags: flags } : {}) } };
}
