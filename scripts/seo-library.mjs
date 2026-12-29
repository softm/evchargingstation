import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Independent @softm/hannun-seo-geo 1.0.1, pinned source and integrity.
const commit = 'ad9be2897676582795e17fee5d1a9654a707e672';
const source = await readFile(new URL('../.seo-geo/index.mjs', import.meta.url)).catch(async error => {
  if (error.code !== 'ENOENT') throw error;
  const response = await fetch('https://raw.githubusercontent.com/softm/hannun-seo-geo/'+commit+'/index.mjs', {signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw Error('SEO module HTTP '+response.status);
  return Buffer.from(await response.arrayBuffer());
});
if (createHash('sha256').update(source).digest('hex') !== '318ba99fbcccfbcbdd37dbac9496ad1b0350c31261ef5f5af2dba092e9ca9fcd') throw Error('Unexpected SEO module checksum');
export const {createSite,groupRegions,esc,link,schema,verifyStaticSite,verifyIndexableHtml} = await import('data:text/javascript;base64,'+source.toString('base64'));
