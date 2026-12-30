import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Independent @softm/hannun-seo-geo 1.0.2, pinned source and integrity.
const commit = '49e79fe87d864fcc40a6b7ca6d40f3c1a292f3ea';
const source = await readFile(new URL('../.seo-geo/index.mjs', import.meta.url)).catch(async error => {
  if (error.code !== 'ENOENT') throw error;
  const response = await fetch('https://raw.githubusercontent.com/softm/hannun-seo-geo/'+commit+'/index.mjs', {signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw Error('SEO module HTTP '+response.status);
  return Buffer.from(await response.arrayBuffer());
});
if (createHash('sha256').update(source).digest('hex') !== 'f543e063c5e525cdc1c817bb6df66f2a2f892b246fd601548430d4c2839e0f80') throw Error('Unexpected SEO module checksum');
export const {createSite,groupRegions,esc,link,schema,verifyStaticSite,verifyIndexableHtml,verifyPublishedPage,verifyPublishedSite} = await import('data:text/javascript;base64,'+source.toString('base64'));
