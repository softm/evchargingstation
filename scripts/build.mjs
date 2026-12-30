import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { compressRegionFiles } from './compress-data.mjs';
import { buildSearchIndex } from './build-search-index.mjs';
import { versionAssets } from './version-assets.mjs';
import { buildAdConfig, normalizeMigratedAdEnvironment } from './ad-config.mjs';

import { linkWorkerFees, stageRegions, workerData } from './worker-data.mjs';
import { publishedRates } from '../public/js/tariff-refresh.js';
import { buildSeo } from './seo.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(path.join(root, 'public'), output, { recursive: true, filter: p => !/\.(?:DS_Store|pyc)$/.test(p) });
await writeFile(path.join(output,'standard-tariffs.json'), JSON.stringify(publishedRates())+'\n');
await versionAssets(output, process.env.GITHUB_SHA || 'local');
const context = { window: {} };
vm.runInNewContext(await readFile(path.join(root, 'public/config.js'), 'utf8'), context);
const config = { ...context.window.EV_CONFIG };
config.groupStatusEnabled = process.env.PUBLIC_EV_GROUP_READS === "true";
const variables = { PUBLIC_NAVER_MAP_CLIENT_ID: 'naverMapClientId', PUBLIC_EV_API_BASE_URL: 'apiBaseUrl', PUBLIC_EV_DATA_BASE_URL: 'dataBaseUrl', PUBLIC_EV_STATUS_API_BASE_URL:'statusApiBaseUrl' };
for (const [key, field] of Object.entries(variables)) {
  // Blank Actions variables must preserve source defaults. Use DISABLE_NAVER_MAP=true to disable explicitly.
  if (process.env[key]) config[field] = process.env[key];
}
const remote = process.env.EV_PAGES_BUILD === 'true';
if (remote) {
  config.apiBaseUrl='';
  config.dataBaseUrl=workerData;
  const statusFile=path.join(output,'data-status.html');
  await writeFile(statusFile,linkWorkerFees(await readFile(statusFile,'utf8')));
} else if (!process.env.PUBLIC_EV_DATA_BASE_URL) {
  config.dataBaseUrl='./data';
}
if (process.env.DISABLE_NAVER_MAP === 'true') config.naverMapClientId = '';
for (const key of ['apiBaseUrl', 'dataBaseUrl','statusApiBaseUrl']) {
  const value = config[key] || '';
  if (/^(?:javascript|data):/i.test(value) || /[\r\n]/.test(value)) throw new Error(`Invalid public URL setting: ${key}`);
  if (/servicekey|apikey|token=/i.test(value)) throw new Error(`Secret-like parameter in public URL setting: ${key}`);
}
await writeFile(path.join(output, 'config.js'), `/* Public settings only. */\nwindow.EV_CONFIG = Object.freeze(${JSON.stringify(config, null, 2)});\n`);
vm.runInNewContext(await readFile(path.join(root, 'public/ad-config.js'), 'utf8'), context);
const {env:adEnvironment,migrated}=normalizeMigratedAdEnvironment(context.window.EV_AD_CONFIG,process.env);
if(migrated)console.warn('Ignored the stale mobile AdFit override after its documented move to list3. No mobile unit is reused or invented.');
const adConfig = buildAdConfig(context.window.EV_AD_CONFIG,adEnvironment);
await writeFile(path.join(output, 'ad-config.js'), `/* Public AdFit configuration. */\nwindow.EV_AD_CONFIG = Object.freeze(${JSON.stringify(adConfig, null, 2)});\n`);
console.log(`AdFit: ${adConfig.enabled ? Object.values(adConfig.units).filter(slot=>slot.unit).length : 0} configured units; actual serving is not verified by a build. Welcome popup ad requests remain disabled.`);
const dataDirectory=path.join(output,'data');
let manifest;
if (remote) {
  await rm(dataDirectory,{recursive:true,force:true});
  manifest=await stageRegions(dataDirectory);
  await buildSeo(output,manifest);
  await rm(dataDirectory,{recursive:true,force:true});
} else {
  // Keep offline builds, local fixtures and development previews self-contained.
  manifest = JSON.parse(await readFile(path.join(dataDirectory,'manifest.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.regions)) throw new Error('Invalid data manifest');
  await compressRegionFiles(dataDirectory, manifest);
  await buildSearchIndex(dataDirectory, manifest);
  await buildSeo(output, manifest);
  await writeFile(path.join(dataDirectory,'manifest.json'), JSON.stringify(manifest) + '\n');
}
await writeFile(path.join(output, 'build-info.json'), JSON.stringify({version:'0.1.0',builtAt:new Date().toISOString(),sourceRevision:process.env.GITHUB_SHA||null,dataMode:manifest.mode,dataBaseUrl:config.dataBaseUrl,scheduledCollectionEnabled:process.env.SCHEDULED_COLLECTION_ENABLED==='true'},null,2)+'\n');
console.log('Web build',manifest.mode,manifest.totalStations,'stations',config.dataBaseUrl);

// Version UI assets independently of scheduled data snapshots.
{
  const io = await import('node:fs/promises');
  const {createHash} = await import('node:crypto');
  const digest = createHash('sha256');
  const dist = new URL('../dist/',import.meta.url);
  const visit = async base => {
    const entries = await io.readdir(new URL(base,dist),{withFileTypes:true});
    for (const e of entries.sort((a,b)=>a.name.localeCompare(b.name))) {
      const name = base + e.name;
      if (e.isDirectory() && ['js','css','lib','shared'].includes(e.name)) await visit(name+'/');
      if (e.isFile() && /\.(?:html|css|m?js)$/.test(name) && !name.endsWith('runtime-config.js'))
        digest.update(name+'\0').update(await io.readFile(new URL(name,dist)));
    }
  };
  await visit('');
  const worker = new URL('sw.js',dist);
  const body = await io.readFile(worker,'utf8');
  await io.writeFile(worker,body.replace('auto057', 'auto057-'+digest.digest('hex').slice(0,16)));
}

// Only the alternate entry loads the pinned entity views.
import {buildEntityRoute} from './entity/route.mjs'
await buildEntityRoute(root+'dist','#007966','https://ev.softm.net/')
