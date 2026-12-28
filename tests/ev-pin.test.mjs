import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeStation} from '../public/js/domain.js';
import {buildMarkerModels,markerHtml,densePins,pinPriority} from '../public/js/map.js';

const now = Date.parse('2026-12-28T01:00:00Z');
function pin(codes, restricted = false, filters = {}) {
  const chargers = [...codes].map((status, i) => ({
    status, outputKw: i ? 200 : 7, observedAt: new Date(status === 's' ? now - 900000 : now).toISOString()
  }));
  const station = {id:'001', name:'충전소', lat:37, lng:127, restricted, chargers};
  const summary = summarizeStation(station, {}, filters, now);
  return buildMarkerModels([station], {summaries:new Map([[station.id, summary]])})[0];
}

test('rank and restriction badges preserve the independent SVG state', () => {
  for (const [codes, tone] of Object.entries({2:'available',3:'charging',4:'stopped',5:'maintenance',6:'reserved',1:'offline',9:'unknown',45:'unavailable',39:'unknown','3s':'unknown'})) {
    for (const restricted of [false,true,null]) {
      const model = pin(codes, restricted);
      assert.equal(model.tone, tone);
      const html = markerHtml(model);
      assert.match(html, /1위<\/span>/);
      assert.match(html, /<svg/);
      assert.equal(html.includes('ev-pin-lock'), restricted === true);
      assert.equal(html.includes('이용 제한'), restricted === true);
      if (tone === 'unknown') assert.doesNotMatch(html, /<strong>0/);
    }
  }
});

test('only eligible fresh waiting chargers set speed, total remains station-wide', () => {
  assert.equal(pin('23').speed, '완속 7kW');
  assert.equal(pin('22').speed, '초급속 200kW');
  assert.equal(pin('22', true, {speed:'slow'}).speed, '완속 7kW');
  assert.match(markerHtml(pin('22', true, {speed:'slow'})), /<strong>1<\/strong><small>\/2/);
  assert.equal(pin('3s').speed, '');
  assert.equal(pin('33').speed, '');
  assert.notEqual(markerHtml(pin('23')),markerHtml(pin('22')));
});

test('dense city views collapse ordinary pins and keep selected, rank and waiting pins above others', () => {
  assert.equal(densePins(307,390,880),true);
  assert.equal(densePins(598,1440,880),true);
  assert.equal(densePins(10,390,880),false);
  const waiting = {number:8000,tone:'available'};
  const ranked = {rank:5,number:5,tone:'unknown'};
  assert.ok(pinPriority({selected:true}) > pinPriority(ranked));
  assert.ok(pinPriority(ranked) > pinPriority(waiting));
  assert.ok(pinPriority(waiting) > pinPriority({number:6,tone:'unknown'}));
});
