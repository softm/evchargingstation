// Pin only presentation order while reading. Updated records and membership
// always come from the caller; a removed record is never reinserted.
export function createResultReturn({key=row=>row.id}={}) {
  let snapshot=null, retained=null, revision=0;
  const reset=()=>{revision++;snapshot=retained=null};
  function capture(rows,id,port,node) {
    if(snapshot || !port || !node || !port.contains(node))return false;
    const order=new Map(rows.map((r,i)=>[String(key(r)),i]));
    if(!order.has(String(id)))return false;
    revision++;retained=null;
    snapshot={id:String(id),order,top:port.scrollTop,left:port.scrollLeft,
      offset:node.getBoundingClientRect().top-port.getBoundingClientRect().top};
    return true;
  }
  function order(rows) {
    const ranks=(snapshot||retained)?.order;
    if(!ranks)return rows;
    const rank=r=>ranks.get(String(key(r)))??ranks.size;
    return rows.slice().sort((a,b)=>rank(a)-rank(b));
  }
  // Select a surviving neighbour from the original order. Never recreate a removed item.
  function apply(saved,port,find){
    if(!port.isConnected)return false;
    let row=find(saved.id);
    if(!row||!port.contains(row)){
      const ids=[...saved.order.keys()],at=ids.indexOf(saved.id);
      for(const id of [...ids.slice(at+1),...ids.slice(0,at).reverse()]){
        row=find(id);
        if(row&&port.contains(row)){saved.id=id;break}
      }
    }
    const doc=port.ownerDocument, active=doc.activeElement;
    const mayFocus=saved.focus&&(!active||active===doc.body||port.contains(active)||active.closest?.('.hn-detail'));
    if(!row||!port.contains(row)){
      if(mayFocus){
        if(!port.hasAttribute('tabindex'))port.tabIndex=-1;
        port.focus({preventScroll:true});
      }
      return false;
    }
    port.scrollLeft=saved.left;
    port.scrollTop=saved.top;
    const delta=row.getBoundingClientRect().top-port.getBoundingClientRect().top-saved.offset;
    if(Math.abs(delta)>=1)port.scrollTop+=Math.round(delta);
    if(mayFocus){
      const target=saved.focus(row);
      if(target&&port.contains(target)&&target!==active)target.focus({preventScroll:true});
    }
    return true;
  }
  function restore(port,find,{retain=false,focus}={}){
    if(!snapshot||!port)return false;
    const saved=snapshot,token=++revision;
    saved.focus=focus;
    retained=retain?saved:null;
    snapshot=null;
    apply(saved,port,find);
    port.ownerDocument.defaultView.requestAnimationFrame(()=>{
      if(token===revision)apply(saved,port,find);
    });
    return true;
  }
  function reapply(port,find){
    if(!retained||!port)return false;
    return apply(retained,port,find);
  }
  return {capture,order,restore,reapply,reset,get active(){return !!snapshot},get retained(){return !!retained}};
}
// Service callbacks own all field names and business defaults. Use this on
// a separate dialog so its draft never mutates the live sidebar on cancel.
export function bindFilterDraft(dialog,{read,write,values,defaults,apply,submit,reset}) {
  const win=dialog.ownerDocument.defaultView;
  const life=new win.AbortController(), options={signal:life.signal};
  const open=()=>{
    if(dialog.open)return;
    write(read());
    dialog.showModal();
  };
  reset.addEventListener('click',()=>write(defaults()),options);
  submit.addEventListener('click',()=>{
    if(!dialog.open)return;
    const patch=values();
    if(apply(patch)!==false)dialog.close();
  },options);
  return {open,destroy(){life.abort();if(dialog.open)dialog.close()}};
}
