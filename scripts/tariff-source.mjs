import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {tariffs, chargeV} from '../public/js/tariff-book.js';
if (process.argv[2] === 'list') {
  console.log(JSON.stringify({...tariffs,PI:{...tariffs.PI,outlet:chargeV.member.outlet}}));
} else if (process.argv[2] === 'release') {
  const {publishedRates} = await import('../public/js/tariff-refresh.js');
  console.log(JSON.stringify(publishedRates()));
} else {
  const {referenceVersion} = await import('../public/js/tariff-refresh.js');
  const input = referenceVersion(JSON.parse(readFileSync(0,'utf8')));
  if (!input) process.exit(1);
  console.log(createHash('sha256').update(JSON.stringify(input)).digest('hex'));
}
