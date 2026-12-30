// The UI and the inventory are deployed independently. Only SEO needs the region
// files during a web build. Never include this staging directory in the site.
import {mkdir, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {setTimeout as delay} from 'node:timers/promises';

export const workerData='https://softm.github.io/evchargingstation-worker/data/';
// Pages removes dist/data after SEO generation. The static link must work
// even without JavaScript, in both the original and the /new/ status page.
export function linkWorkerFees(html) {
  const href='href="./data/fees.json"';
  if (!html.includes(href)) throw Error('Missing local fee link in data-status.html');
  return html.replaceAll(href,`href="${new URL('fees.json',workerData)}"`);
}

export async function stageRegions(dir, fetcher=fetch) {
  async function read(file) {
    for(let n=0;;n++){
      try {
        const res=await fetcher(new URL(file,workerData),{redirect:'error',cache:'no-store',
          headers:{Origin:'https://ev.softm.net'},signal:AbortSignal.timeout(45000)});
        if (!res.ok || !['*','https://ev.softm.net'].includes(res.headers.get('access-control-allow-origin')))
          throw Error('Data host HTTP or CORS failure for '+file);
        return Buffer.from(await res.arrayBuffer());
      } catch(error) {
        if(n===2) throw error;
        await delay(1200*(n+1));
      }
    }
  }
  const m=JSON.parse(await read('manifest.json'));
  if(m.schemaVersion!==1 || m.mode!=='snapshot'|| !m.regions?.length || !m.totalStations ||
     !m.totalChargers || !/^search\/stations-[a-f0-9]{20}\.json\.gz$/.test(m.searchIndex?.path)) throw Error('Invalid data release');
  const seen=new Set();
  let stations=0, chargers=0, release;
  for(const entry of m.regions){
    const match=/^releases\/(\d{8}T\d{6}-[a-f0-9]{10})\/regions\/(\d{2})\.json\.gz$/.exec(entry.path);
    if(!match || entry.code!==match[2] || seen.has(entry.code) || (release&&match[1]!==release)) throw Error('Invalid region path');
    seen.add(entry.code);
    release=match[1];
    const bytes=await read(entry.path);
    const data=JSON.parse(gunzipSync(bytes,{maxOutputLength:256*1024*1024}));
    if(bytes.length!==entry.compressedBytes || data.regionCode!==entry.code || data.mode!=='snapshot' ||
       data.complete!==true || data.generatedAt!==m.generatedAt || data.stations.length!==entry.stationCount ||
       data.stations.reduce((n,s)=>n+s.chargers.length,0)!==entry.chargerCount) throw Error('Incomplete region '+entry.code);
    stations+=entry.stationCount;
    chargers+=entry.chargerCount;
    const path=join(dir,entry.path);
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path,bytes);
  }
  if(stations!==m.totalStations||chargers!==m.totalChargers) throw Error('Mismatched regional totals');
  return m;
}
