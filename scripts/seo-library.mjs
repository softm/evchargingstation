import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Independent @softm/hannun-seo-geo 1.0.3, pinned source and integrity.
const commit = '7217473ea4364439f6f74f6201df2f8af2d89438';
const source = await readFile(new URL('../.seo-geo/index.mjs', import.meta.url)).catch(async error => {
  if (error.code !== 'ENOENT') throw error;
  const response = await fetch('https://raw.githubusercontent.com/softm/hannun-seo-geo/'+commit+'/index.mjs', {signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw Error('SEO module HTTP '+response.status);
  return Buffer.from(await response.arrayBuffer());
});
if (createHash('sha256').update(source).digest('hex') !== '67c6b67e9a37a2baf7de42b311781623acb1984ea921ba437698ef26184e74a5') throw Error('Unexpected SEO module checksum');
export const {createSite,groupRegions,esc,link,schema,verifyStaticSite,verifyIndexableHtml,verifyPublishedPage,verifyPublishedSite} = await import('data:text/javascript;base64,'+source.toString('base64'));
