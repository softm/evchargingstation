// Stable partition of the published inventory. No user input becomes a path.
export function shard(id) {
  let hash=0;
  for (const ch of id) hash=(Math.imul(hash,31)+ch.charCodeAt(0)) & 255;
  return hash.toString(16).padStart(2,'0');
}
export function partition(index) {
  const parts=new Map();
  const coverage=new Map(index.regions.map(r=>[r.regionCode,r.complete===false?null:r.statusCoverageAt]));
  for(const row of index.stations) {
    const [id,region]=row;
    const key=shard(id);
    if(!parts.has(key))parts.set(key,Object.create(null));
    const observed=coverage.get(region);
    // Use only a complete collection's coverage time. Never substitute build time.
    parts.get(key)[id]=[region,row[7],observed||null,row.at(-1).map(c=>[c[0],c[3],c[4]])];
  }
  return parts;
}
