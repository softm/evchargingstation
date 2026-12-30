// The web release is the trust boundary for reviewed private price facts.
// Source-page fingerprints and publisher averages are never rate inputs.
import {tariffs, reviewedOn, chargeV} from './tariff-book.js';

const dayOf = now => new Date(now + 9 * 3600000).toISOString().slice(0,10);
const day = str => typeof str === 'string' && /^\d{4}-\d\d-\d\d$/.test(str) &&
  Number.isFinite(Date.parse(str)) && new Date(str).toISOString().startsWith(str);
const price = n => Number.isFinite(n) && n >= 1 && n <= 2000 && Number(n.toFixed(2)) === n;

export function referenceVersion(value, now=Date.now()) {
  if (value?.schemaVersion !== 1 || value.mode !== 'public_reference' || value.currency !== 'KRW' ||
      value.unit !== 'kWh' || value.source?.url !== 'https://ev.or.kr/nportal/evcarInfo/initEvcarChargePriceV2.do' ||
      !Array.isArray(value.operators) || value.operators.length !== 1) return null;
  const op = value.operators[0];
  const edges = [0,30,50,100,200,null];
  const today = dayOf(now);
  if (op?.operatorId !== 'ME' || !tariffs.ME.names.includes(op.name) ||
      !day(op.updatedAt) || op.updatedAt > today || !Array.isArray(op.rates) || op.rates.length !== 5) return null;
  const rates = [...op.rates].sort((a,b)=>a?.minKw-b?.minKw);
  const from = rates[0]?.effectiveFrom;
  if (!day(from) || from < tariffs.ME.from || from > today) return null;
  if (!rates.every((r,i)=>r?.minKw === edges[i] && r.maxKwExclusive === edges[i+1] &&
    r.kind === ['slow','medium','fast','fast','fast'][i] && r.membership === 'member' &&
    r.basis === 'official_output_tier' && price(r.minPrice) && r.minPrice === r.maxPrice &&
    r.effectiveFrom === from && (r.effectiveUntil == null || (day(r.effectiveUntil) && today < r.effectiveUntil)))) return null;
  return {from,updatedAt:op.updatedAt,prices:rates.map(r=>r.minPrice)};
}

export function publishedRates() {
  const operators = [];
  for (const [id,b] of Object.entries(tariffs)) {
    if (b.use !== 'public_fact') continue;
    operators.push({id,source:b.source,reviewedOn:b.reviewedOn || reviewedOn,
      from:b.from || b.reviewedOn || reviewedOn,until:b.until ?? null,
      bands:b.bands.map(([lo,hi,m,g])=>[lo,hi===Infinity?null:hi,m,g]),
      ...(id==='PI'?{outlet:chargeV.member.outlet}:{})});
  }
  return {schemaVersion:1,mode:'reviewed_standard',currency:'KRW',unit:'kWh',operators};
}

export function mergeRates(previous, data, now=Date.now()) {
  if (data?.schemaVersion !== 1 || data.mode !== 'reviewed_standard' || data.currency !== 'KRW' ||
      data.unit !== 'kWh' || !Array.isArray(data.operators)) throw Error('Invalid tariff release');
  const today = dayOf(now);
  const next = new Map(previous);
  for (const base of publishedRates().operators) {
    const rows = data.operators.filter(row=>row?.id === base.id);
    const r = rows[0], old = previous.get(base.id) || base;
    if (rows.length !== 1 || r.source !== base.source || !day(r.reviewedOn) ||
        r.reviewedOn > today || r.reviewedOn <= old.reviewedOn || !day(r.from) ||
        r.from < old.from || r.from > today || !(r.until === null || (day(r.until) && r.until > r.from)) ||
        !Array.isArray(r.bands) || r.bands.length !== base.bands.length) continue;
    if (!base.bands.every(([lo,hi,m,g],i)=>{
      const band = r.bands[i];
      return Array.isArray(band) && band.length === 4 && band[0] === lo && band[1] === hi &&
        (m===null ? band[2]===null : price(band[2])) && (g===null ? band[3]===null : price(band[3]));
    })) continue;
    if (tariffs[r.id].commonGuest && !r.bands.every(b=>b[3]===r.bands[0][3])) continue;
    if (r.id === 'PI' && !price(r.outlet)) continue;
    if (r.id === 'BN' && !r.bands.every(b=>b[2]===b[3])) continue;
    next.set(r.id,{reviewedOn:r.reviewedOn,from:r.from,until:r.until,outlet:r.outlet,
      bands:r.bands.map(([lo,hi,m,g])=>[lo,hi??Infinity,m,g])});
  }
  return next;
}

export class TariffRefresh {
  rates = new Map();
  retryAt = 0;
  async update(now=Date.now(), request=fetch) {
    if (now < this.retryAt) return;
    this.retryAt = now + 5*60000;
    try {
      const response = await request(new URL('../standard-tariffs.json',import.meta.url),
        {cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(5000)});
      if (!response.ok) return;
      this.rates = mergeRates(this.rates,await response.json(),now);
      this.retryAt = now + 3600000;
    } catch { /* Use the last validated release, never advance a review date on failure. */ }
  }
  accept(value,now=Date.now()) {
    const current = referenceVersion(value,now);
    const last = referenceVersion(this.catalog,now);
    if (current && (!last || (current.from >= last.from && current.updatedAt >= last.updatedAt &&
        (current.updatedAt > last.updatedAt || current.from > last.from ||
          current.prices.every((p,i)=>p===last.prices[i]))))) this.catalog = value;
    if (value?.mode === 'licensed_publisher' && Array.isArray(value.operators) &&
        value.currency === 'KRW' && value.unit === 'kWh') return {...value,standards:this.rates};
    const valid = referenceVersion(this.catalog,now);
    return {...(valid ? this.catalog : {operators:[]}),standards:this.rates};
  }
}
