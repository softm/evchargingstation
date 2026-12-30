import {mapIcon} from '../vendor/hannun-map/icons.mjs';
import {mountCompareTray} from '../vendor/hannun-map/compare-tray.mjs';
import {renderComparisonTable,toggleCollectionId} from '../vendor/hannun-map/comparison-workspace.mjs';

// Save identity only. Resolve prices and status from the current data on every open.
export function mountStationComparison({list,detail,key,rows,fields,select,toast}){
  const read=(suffix,fallback)=>{try{return JSON.parse(localStorage.getItem(key+suffix))??fallback}catch{return fallback}};
  const save=(suffix,value)=>{try{localStorage.setItem(key+suffix,JSON.stringify(value))}catch{toast('현재 화면에서만 유지됩니다.')}};
  const stored=read(':compare',[]);
  let items=Array.isArray(stored)?stored.filter(x=>typeof x?.id==='string'&&typeof x.name==='string').slice(0,4):[];
  const tools=document.createElement('section');
  tools.className='station-tools';
  tools.innerHTML='<div class="station-views" role="group" aria-label="목록 표시"><button type="button" data-density="cards">카드형</button><button type="button" data-density="rows">목록형</button><button type="button" data-density="simple">간단형</button><button type="button" data-open></button></div>';
  list.before(tools);
  const open=tools.querySelector('[data-open]');
  const dialog=document.createElement('dialog');
  dialog.className='station-compare';
  dialog.setAttribute('aria-label','담은 충전소 비교');
  dialog.innerHTML='<header><strong>담은 충전소 비교</strong><button type="button">닫기</button></header><div></div>';
  document.body.append(dialog);
  dialog.querySelector('button').onclick=()=>dialog.close();
  const tableRows=new Map();
  function table(){
    const wanted=new Set(items.map(x=>x.id));
    const index=tableRows;
    for(const row of rows())if(wanted.has(String(row.id)))index.set(String(row.id),row);
    renderComparisonTable(dialog.querySelector('div'),{
      items,showDifferences:true,empty:'목록이나 상세 화면에서 충전소를 담아 주세요.',
      fields:fields.map(([label,value])=>({label,value:x=>index.has(x.id)?value(index.get(x.id)):'현재 조회 범위 밖'})),
      onSelect:id=>{
        const row=index.get(id);
        if(!row){window.alert('검색 지역을 변경한 뒤 다시 선택해 주세요.');return}
        dialog.close();select(row.id);
      },
      onRestore:(id,item)=>{
        if(items.some(x=>x.id===id))return;
        if(items.length>=4){toast('충전소는 최대 4곳까지 비교할 수 있습니다.');return}
        items=[...items,item];update();
      },
      onRemove:id=>{items=items.filter(x=>x.id!==id);update()}
    });
  }
  function show(){tableRows.clear();table();dialog.showModal()}
  dialog.addEventListener('close',()=>{if(!dialog.open)tableRows.clear()});
  open.onclick=show;
  const dock=document.querySelector('.map-focus-dock,#mobile-focus-dock');
  const quick=document.createElement('button');
  quick.type='button';
  quick.className='station-quick-compare';
  const caption=document.createElement('span');
  quick.append(mapIcon(document,'compare'),caption);
  quick.onclick=show;
  dock?.insertBefore(quick,dock.lastElementChild);
  let tray;
  function mountOverlay(root){
    root.querySelector('.hn-tools').after(tools);
    tray=mountCompareTray(root,{care:true,limit:4,onOpen:show,onClear:()=>{
      if(window.confirm('담은 충전소를 모두 비울까요?')){items=[];update()}
    }});
    refresh();
  }
  function density(mode){
    list.dataset.density=mode;
    for(const b of tools.querySelectorAll('[data-density]'))b.setAttribute('aria-pressed',String(b.dataset.density===mode));
  }
  const mode=read(':view','cards');
  density(['cards','rows','simple'].includes(mode)?mode:'cards');
  for(const b of tools.querySelectorAll('[data-density]'))b.onclick=()=>{density(b.dataset.density);save(':view',b.dataset.density)};
  function refresh(){
    open.textContent='비교함 '+items.length;
    caption.textContent='비교 '+items.length;
    quick.setAttribute('aria-label','담은 충전소 '+items.length+'곳 비교');
    tray?.update(items);
    for(const b of document.querySelectorAll('[data-station-compare]')){
      const i=items.findIndex(x=>x.id===b.dataset.stationCompare);
      b.setAttribute('aria-pressed',String(i>=0));
      b.textContent=i<0?'＋ 담기':(i+1)+' · 빼기';
    }
    if(dialog.open)table();
  }
  function update(){
    save(':compare',items);refresh();
    if(document.documentElement.dataset.entity)list.dispatchEvent(new Event('entitycollection'));
    if(list.closest('[data-workspace=saved]'))list.dispatchEvent(new Event('comparisonchange'));
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest('[data-station-compare]');
    if(!b)return;
    toggle(b.dataset.stationCompare,b.dataset.stationName);
  });
  function toggle(id,name){
    const ids=new Set(items.map(x=>x.id));
    if(!toggleCollectionId(ids,id,4)){toast('충전소는 최대 4곳까지 비교할 수 있습니다.');return}
    items=ids.has(id)?[...items,{id,name}]:items.filter(x=>x.id!==id);
    update();
  }
  function compared(){
    const wanted=new Set(items.map(i=>i.id));
    const found=new Map(rows().filter(r=>wanted.has(String(r.id))).map(r=>[String(r.id),r]));
    return items.map(i=>found.get(i.id)||i);
  }
  return {mountOverlay,refresh,compared,toggle,get ids(){return items.map(i=>i.id)},button(row,escape){
    const i=items.findIndex(x=>x.id===String(row.id));
    return '<button type="button" data-station-compare="'+escape(row.id)+'" data-station-name="'+escape(row.name)+'" aria-pressed="'+(i>=0)+'">'+(i<0?'＋ 담기':(i+1)+' · 빼기')+'</button>';
  }};
}
