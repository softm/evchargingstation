import {chargerMatches,confirmation,distanceKm,filterStations} from './domain.js';

// The availability filter must not hide candidates before they can be checked.
export function nearestStale(stations, state, client, now, threshold) {
  const filters = {...state.filters,available:false};
  const matches = filterStations(stations,state.regions,filters,state.favorites,now,threshold);
  const nearest = [];
  for (const station of matches) {
    const entry = client.state(station.id);
    if (entry.pending || entry.retryAt > now) continue;
    const region = state.regions.get(String(station.regionCode));
    if (!station.chargers.some(c=>chargerMatches(c,filters) && !confirmation(c,region,now,threshold).fresh)) continue;
    const km = distanceKm(state.center,station);
    if (nearest.length === 3 && km >= nearest[2].km) continue;
    nearest.push({station,km});
    nearest.sort((a,b)=>a.km-b.km);
    if (nearest.length>3) nearest.pop();
  }
  return nearest.map(item=>item.station);
}

// Share the detail cache. Never fan out nationwide or continue after a failure.
export async function checkNearby(rows, client, current) {
  let checked = 0;
  for (const row of rows.slice(0,3)) {
    if (!current()) break;
    const result = await client.refresh(row);
    if (result?.error) return {checked,error:result.error};
    if (result?.data) checked++;
  }
  return {checked,error:''};
}
