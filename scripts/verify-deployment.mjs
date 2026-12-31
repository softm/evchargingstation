import { setTimeout as delay } from 'node:timers/promises';
import { gunzipSync } from 'node:zlib';
import { summarizeCollection } from '../public/js/data-status-model.js';
import { validAdUnit } from '../public/js/ads.js';
import { unpackSearchIndex } from '../public/js/national-search.js';
import vm from 'node:vm';
import {workerData} from './worker-data.mjs';
import {buildAdConfig} from './ad-config.mjs';

const rawUrl = process.env.DEPLOYMENT_URL || process.argv[2];
if (!rawUrl) throw new Error('Set DEPLOYMENT_URL or provide the published app URL.');
const base = new URL(rawUrl.endsWith('/') ? rawUrl : `${rawUrl}/`);
if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
  throw new Error('Deployment URL must be a public HTTP(S) path without credentials or query parameters.');
}
if (base.hostname==='ev.softm.net') base.protocol='https:';
const expectedRevision = process.env.EXPECTED_REVISION || '';
const attempts = Number(process.env.DEPLOYMENT_CHECK_ATTEMPTS || 8);
if (!Number.isInteger(attempts) || attempts < 1 || attempts > 12) throw new Error('Invalid retry count.');

async function get(resource, json = false) {
  const fromWorker=resource.startsWith('data/');
  const url = fromWorker ? new URL(resource.slice(5),workerData) : new URL(resource,base);
  if(fromWorker && !url.href.startsWith(workerData)) throw Error('Unexpected data path');
  // Ask the CDN for the currently published release, not a cached previous build.
  url.searchParams.set('verify', `${expectedRevision.slice(0, 12) || 'current'}-${Date.now()}`);
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect:fromWorker?'error':'follow',headers: { 'Cache-Control': 'no-cache', ...(fromWorker?{Origin:base.origin}:{}) } });
  if (fromWorker && !['*',base.origin].includes(response.headers.get('access-control-allow-origin'))) throw Error('Data CORS mismatch');
  if (!response.ok) throw new Error(`${resource}: HTTP ${response.status}`);
  return json === 'bytes' ? new Uint8Array(await response.arrayBuffer()) : json ? response.json() : response.text();
}

async function verify() {
  const [html, build, manifest, fees, app, css, statusPage, statusScript, statusCss, layoutCss, ads, adCss, adConfig, privacy, detailScript, detailCss] = await Promise.all([
    get('./'), get('build-info.json', true), get('data/manifest.json', true), get('data/fees.json', true), get('js/app.js'), get('css/app.css'),
    get('data-status.html'), get('js/data-status.js'), get('css/data-status.css'), get('css/layout.css'),
    get('js/ads.js'), get('css/ads.css'), get('ad-config.js'), get('privacy.html'), get('js/station-details.js'), get('css/details.css')
  ]);
  if (!html.includes('id="appLayout"') || !html.includes('./js/app.js')) throw new Error('Published root is not the charging app.');
  const settings={window:{}};
  vm.runInNewContext(await get('config.js'),settings,{timeout:1000});
  const config=settings.window.EV_CONFIG;
  if (build.dataBaseUrl!==workerData || config?.apiBaseUrl || config?.dataBaseUrl!==workerData) throw Error('Wrong public data address');
  if (!build.sourceRevision) throw new Error('Published build has no source revision.');
  if (expectedRevision && build.sourceRevision !== expectedRevision) throw new Error('Published revision does not match this workflow.');
  if (expectedRevision && !html.includes(`./js/app.js?v=${expectedRevision}`)) throw new Error('Published entrypoint has no release cache version.');
  if (!app.includes('new DataClient(') || !css.includes('.app-layout')) throw new Error('Published application assets are missing.');
  if (!html.includes('./css/layout.css') || !html.includes('id="filterDialog"') || !layoutCss.includes('.filter-dialog')) {
    throw new Error('Published sidebar layout or filter panel assets are missing.');
  }
  const cardPath = html.match(/href="\.\/(js\/detail-cards-[a-f0-9]{10}\.css)(?:\?[^"]*)?"/)?.[1];
  if (!cardPath) throw new Error('Missing shared detail card stylesheet link.');
  const cards = await get(cardPath);
  if (!html.includes('./css/details.css') || !detailScript.includes('stationStatusCounts')
      || !detailScript.includes('chargerRowsHTML') || !detailCss.includes('.detail-status-grid')
      || !cards.includes('[data-hn-card]') || !cards.includes('[data-hn-badge]')
      || !app.includes('data-hn-card') || !app.includes('data-hn-badges')
      || !detailScript.includes('data-action="refresh-status"') || !detailScript.includes('detail-confirmed')
      || !app.includes('tariffGuideHTML') || !statusPage.includes('id="tariffSummary"')) {
    throw new Error('Published charging detail cards, status controls or tariff coverage assets are missing.');
  }
  if (detailScript.includes('data-detail-section="status-method"') || detailScript.includes('상태 집계 기준과 갱신 주기')) {
    throw new Error('Obsolete charging status explanation is still published.');
  }
  const adContext={window:{}};vm.runInNewContext(adConfig,adContext);
  const publishedAds=buildAdConfig(adContext.window.EV_AD_CONFIG,{});
  const adUnit=publishedAds.units.list1.unit;
  const [adList,adBottom,adWelcome]=await Promise.all([get('js/ad-list.js'),get('js/ad-bottom.js'),get('js/ad-welcome.js')]);
  if (!html.includes('id="adfitBanner"') || !html.includes('./ad-config.js') || !html.includes('./css/ads.css')
      || !ads.includes('mountAdBanner') || !adCss.includes('.adfit-banner')
      || !app.includes('listAds.render(') || !adList.includes('mountListAds') || !adBottom.includes('mountBottomAd') || !adWelcome.includes('mountWelcome')
      || !html.includes('id="bottomAd"') || !html.includes('id="welcomeAdDialog"') || !privacy.includes('카카오 AdFit')
      || typeof adUnit !== 'string' || (adUnit && !validAdUnit(adUnit))) throw new Error('Published AdFit integration assets/configuration are missing or invalid.');
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.regions)) throw new Error('Published data manifest is invalid.');
  if (!html.includes('./data-status.html') || !statusPage.includes('id="dataSummary"')
      || !statusPage.includes('./js/data-status.js') || !statusScript.includes('summarizeCollection')
      || !statusCss.includes('.metrics')) throw new Error('Mandatory data status page or its entry link/assets are missing.');
  const feeHref=`href="${new URL('fees.json',workerData)}"`;
  for (const page of [statusPage,await get('new/data-status.html')]) {
    if (!page.includes(feeHref) || page.includes('href="./data/fees.json"'))
      throw Error('Published status page must link to the Worker Pages fee catalog');
  }
  if (summarizeCollection(manifest).problems.length) throw new Error('Published collection totals do not match regional results.');
  if (!manifest.searchIndex || !/^search\/stations-[a-f0-9]{20}\.json\.gz$/.test(manifest.searchIndex.path)
      || manifest.searchIndex.stationCount !== manifest.totalStations || manifest.searchIndex.chargerCount !== manifest.totalChargers
      || !app.includes('loadNationwide')) throw new Error('Published nationwide search assets or counts are missing.');
  const searchBytes = await get('data/' + manifest.searchIndex.path,'bytes');
  const searchData = JSON.parse(new TextDecoder().decode(searchBytes[0] === 0x1f && searchBytes[1] === 0x8b ? gunzipSync(searchBytes) : searchBytes));
  unpackSearchIndex(searchData,manifest.searchIndex);
  if (typeof build.scheduledCollectionEnabled !== 'boolean') throw new Error('Published collection schedule setting is missing.');
  if (fees.schemaVersion !== 1 || fees.currency !== 'KRW' || fees.unit !== 'kWh' || !Array.isArray(fees.operators)
      || fees.operators.some(operator => !operator.operatorId || !Array.isArray(operator.rates))) {
    throw new Error('Published tariff guidance JSON is invalid.');
  }
  if (manifest.dataCompleteness) {
    for (const [group, values] of Object.entries(manifest.dataCompleteness)) {
      const total = group === 'charger' ? manifest.totalChargers : manifest.totalStations;
      for (const count of Object.values(values)) {
        if (!Number.isInteger(count) || count < 0 || count > total) throw new Error('Published completeness counts are invalid.');
      }
    }
  }
  if (!['unconfigured', 'snapshot', 'live'].includes(manifest.mode) || build.dataMode !== manifest.mode) {
    throw new Error('Published build and production data modes disagree.');
  }
  if (manifest.mode === 'unconfigured' && (manifest.totalStations !== 0 || manifest.totalChargers !== 0 || manifest.regions.length)) {
    throw new Error('Unconfigured production must not contain example stations.');
  }
  if (manifest.regions.length) {
    // Do not accept a green deploy when a shard is missing or gzip JSON is invalid.
    const entry = [...manifest.regions].sort((a, b) => a.chargerCount - b.chargerCount)[0];
    const bytes = await get('data/' + entry.path, 'bytes');
    const gz = bytes[0] === 0x1f && bytes[1] === 0x8b;
    const region = JSON.parse(new TextDecoder().decode(gz ? gunzipSync(bytes) : bytes));
    if (region.schemaVersion !== 1 || String(region.regionCode) !== String(entry.code)
        || !Array.isArray(region.stations) || region.stations.length !== entry.stationCount) {
      throw new Error('Published region data does not match its manifest.');
    }
    if (entry.encoding === 'gzip' && !entry.path.endsWith('.json.gz')) {
      throw new Error('Compressed region path does not match its encoding.');
    }
  }
  if (manifest.mode === 'unconfigured') console.warn('Site is published; official data remains unconfigured.');
  if(base.origin==='https://ev.softm.net'){
    const [sitemap,robots,guide,regions,guideText]=await Promise.all(
      ['sitemap.xml','robots.txt','guide/','region/','llms.txt'].map(resource=>get(resource))
    );
    const locs=xml=>[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
    const urls=[];
    if(sitemap.includes('<sitemapindex')){
      for(const url of locs(sitemap)){
        if(!url.startsWith(base.href)||!/^sitemap-\d+\.xml$/.test(url.slice(base.href.length)))throw Error('Unexpected sitemap shard');
        urls.push(...locs(await get(url)));
      }
    }else urls.push(...locs(sitemap));
    if(!urls.length||new Set(urls).size!==urls.length||urls.some(url=>!url.startsWith(base.href))||
       !robots.includes('Sitemap: '+base.href+'sitemap.xml')||!guideText.includes(base.href+'guide/'))
      throw Error('Published SEO discovery files do not match the production domain');
    const checkPage=(content,route,type)=>{
      const blocks=[...content.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
      if(!content.includes('rel="canonical" href="'+base.href+route+'"')||
         !blocks.some(m=>JSON.parse(m[1])['@type']===type)) throw Error('SEO verification failed: '+route);
    };
    checkPage(html,'','WebSite');
    checkPage(guide,'guide/','FAQPage');
    checkPage(regions,'region/','BreadcrumbList');
    const entry=urls.find(url=>url.startsWith(base.href+'region/')&&url!==base.href+'region/');
    if(manifest.totalStations>0 && manifest.mode!=='demo' && !entry) throw Error('Missing regional pages');
    if(entry) checkPage(await get(entry),entry.slice(base.href.length),'ItemList');
    console.log('Published SEO URLs:',urls.length,'origin:',base.origin);
  }
  console.log(JSON.stringify({ url: base.href, sourceRevision: build.sourceRevision, dataMode: manifest.mode,
    stations: manifest.totalStations, chargers: manifest.totalChargers,
    tariffs: fees.operators.length, feeMode: fees.mode,
    completeness: manifest.dataCompleteness || null,
    regionStorage: manifest.regionStorage || null, adFitConfigured:publishedAds.enabled&&Object.values(publishedAds.units).some(slot=>validAdUnit(slot.unit)),adFitConfiguredPlacements:Object.entries(publishedAds.units).filter(([,slot])=>slot.unit).map(([name])=>name),welcomeAdRequestsEnabled:false, verifiedAt: new Date().toISOString() }));
}

for (let attempt = 1; attempt <= attempts; attempt++) {
  try {
    await verify();
    break;
  } catch (error) {
    if (attempt === attempts) throw error;
    console.warn(`Published app check ${attempt}/${attempts}: ${error.message}. Retrying after CDN propagation.`);
    await delay(10_000);
  }
}
