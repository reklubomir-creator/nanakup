// Variables used by Scriptable.
// icon-color: deep-purple; icon-glyph: shopping-basket;
// NaNákup widget v1.6 – dedicated scoped account, never Google credentials.
const KEY = 'NaNakup.widget.v1';
const API_KEY = 'AIzaSyD6oymOGCwCPiMPyNVgJc3S6x6pwb89kA8'; // public Firebase client ID
const BASE = 'https://firestore.googleapis.com/v1/projects/nanakup-eab4d/databases/(default)/documents';
const WEB = 'https://nanakup.lubarek.cz/';
function adaptive(light,dark,opacity=1){
  const l=new Color(light,opacity),d=new Color(dark,opacity);
  return typeof Color.dynamic==='function'?Color.dynamic(l,d):l;
}
const colors = {ink:adaptive('#1c1c1e','#f2f2f7'),paper:adaptive('#f2f2f7','#1c1c1e'),muted:adaptive('#636366','#aeaeb2'),accent:adaptive('#987000','#f3c66a'),green:adaptive('#248a3d','#81d994'),row:adaptive('#8e8e93','#ebebf5',.09),border:adaptive('#8e8e93','#ebebf5',.17)};
const family = config.widgetFamily || 'medium';
function stored(){try{return Keychain.contains(KEY)?JSON.parse(Keychain.get(KEY)):null}catch{return null}}
function saveAccount(a){Keychain.set(KEY,JSON.stringify(a))}
async function request(url,method='GET',body=null,token=null,contentType='application/json'){
  const r=new Request(url);r.method=method;r.timeoutInterval=15;
  // Scriptable bridges Request properties to native objects. Assign headers as one
  // whole dictionary rather than mutating a potentially detached getter result.
  const headers={Accept:'application/json'};
  if(token)headers.Authorization='Bearer '+String(token);
  if(body!==null){headers['Content-Type']=contentType;r.body=contentType==='application/json'?JSON.stringify(body):body}
  r.headers=headers;
  let value;
  try{value=await r.loadJSON()}catch(e){if(!r.response?.statusCode)throw new Error('OFFLINE');throw new Error('HTTP_'+r.response.statusCode)}
  if(r.response?.statusCode>=400 || value?.error)throw new Error(value?.error?.message || 'HTTP_'+r.response.statusCode);
  return value;
}
async function createAccount(){
  const a=await request('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+API_KEY,'POST',{returnSecureToken:true});
  if(!a.localId||!a.refreshToken||!a.idToken)throw new Error('ACCOUNT');
  const account={uid:a.localId,refresh:a.refreshToken,id:a.idToken,expires:Date.now()+Number(a.expiresIn)*1000};saveAccount(account);return account;
}
async function renew(account){
  if(account.id&&account.expires>Date.now()+120000)return account;
  const a=await request('https://securetoken.googleapis.com/v1/token?key='+API_KEY,'POST','grant_type=refresh_token&refresh_token='+encodeURIComponent(account.refresh),null,'application/x-www-form-urlencoded');
  if(a.user_id!==account.uid||!a.refresh_token||!a.id_token)throw new Error('ACCOUNT_CHANGED');
  const next={uid:account.uid,refresh:a.refresh_token,id:a.id_token,expires:Date.now()+Number(a.expires_in)*1000};saveAccount(next);return next;
}
async function readList(a){
  let grant;
  try{grant=await request(BASE+'/widgetLinks/'+encodeURIComponent(a.uid),'GET',null,a.id)}catch(e){if(/PERMISSION_DENIED|Missing or insufficient permissions|HTTP_403|HTTP_404|NOT_FOUND/i.test(e.message))throw new Error('NOT_PAIRED');throw e}
  const id=grant.fields?.listId?.stringValue, label=grant.fields?.label?.stringValue,canCheck=grant.fields?.canCheck?.booleanValue===true;
  if(!id||!label)throw new Error('NOT_PAIRED');
  const result=await request(BASE+'/lists/'+encodeURIComponent(id)+':runQuery','POST',{structuredQuery:{from:[{collectionId:'items'}],where:{fieldFilter:{field:{fieldPath:'done'},op:'EQUAL',value:{booleanValue:false}}},select:{fields:[{fieldPath:'name'},{fieldPath:'qty'},{fieldPath:'rank'}]}}},a.id);
  if(!Array.isArray(result))throw new Error('BAD_DATA');
  const items=result.filter(row=>row.document).map(row=>{const f=row.document.fields||{};return {id:row.document.name?.split('/').pop()||'',version:row.document.updateTime||'',name:f.name?.stringValue||'',qty:f.qty?.stringValue||'',rank:Number(f.rank?.integerValue??f.rank?.doubleValue??0)}}).filter(x=>x.name).sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,'cs'));
  return {id,label,canCheck,items,time:Date.now()};
}
const isLarge=family==='large';
// Stack actions allow small native-looking checkboxes without the large system buttons.
const compactLarge=isLarge&&typeof(new ListWidget().addStack()).setAction==='function';
function largeRowCount(){
  if(!compactLarge)return 5;
  try{
    const screen=Device.screenSize(),width=Math.min(screen.width,screen.height);
    if(!Device.isPad()){
      if(width>=400)return 10;
      if(width>=390)return 9;
    }
  }catch{}
  return 8;
}
const largeRows=largeRowCount();
const pageSize=family==='small'?1:family==='medium'?3:isLarge?largeRows*2:5;
const PAGE_KEY=KEY+'.page.'+family;
function pageCount(data){return Math.max(1,Math.ceil(data.items.length/pageSize))}
function clampPage(data,p){return Math.min(pageCount(data)-1,Math.max(0,Number.isInteger(p)?p:0))}
function getPage(data){
  try{const p=Keychain.contains(PAGE_KEY)?JSON.parse(Keychain.get(PAGE_KEY)):null;return clampPage(data,p?.listId===data.id?p.index:0)}catch{return 0}
}
function setPage(data,index){try{Keychain.set(PAGE_KEY,JSON.stringify({listId:data.id,index:clampPage(data,index)}))}catch{}}
function pageAction(data,index){return JSON.stringify(['page',data.id,family,index])}
function handlePage(data,action){
  let value;try{value=JSON.parse(action?.id)}catch{return false}
  if(!Array.isArray(value)||value[0]!=='page')return false;
  if(value.length===4&&value[1]===data.id&&value[2]===family&&Number.isInteger(value[3])&&family!=='small')setPage(data,value[3]);
  return true; // Local navigation never writes to the shopping list.
}
function actionId(list,item){return JSON.stringify(['check',list.id,item.id,item.version]);}
async function performCheck(account,data,action){
  if(!data.canCheck||typeof action?.id!=='string')return false;
  let value;try{value=JSON.parse(action.id)}catch{return false}
  if(!Array.isArray(value)||value.length!==4||value[0]!=='check'||value[1]!==data.id)return false;
  const item=data.items.find(i=>i.id===value[2]&&i.version===value[3]&&i.version);
  if(!item||!/^[A-Za-z0-9_-]+$/.test(item.id))return false;
  const doc='projects/nanakup-eab4d/databases/(default)/documents/lists/'+data.id+'/items/'+item.id;
  // Update mask and exact revision: no broad overwrite, no duplicate writes on retry.
  await request(BASE+':commit','POST',{writes:[{update:{name:doc,fields:{done:{booleanValue:true}}},updateMask:{fieldPaths:['done']},currentDocument:{updateTime:item.version}}]},account.id);
  return true;
}
function label(stack,str,size,color=colors.ink,bold=false){const t=stack.addText(String(str));t.font=bold?Font.boldSystemFont(size):Font.systemFont(size);t.textColor=typeof color==="string"?new Color(color):color;t.lineLimit=1;t.minimumScaleFactor=.65;return t}
function largeColumnWidth(){
  let width=375;
  try{const screen=Device.screenSize();width=Device.isPad()?350:Math.min(screen.width,screen.height)}catch{}
  return Math.max(108,Math.min(155,Math.floor((width-86)/2)));
}
function icon(stack){
  try{
    const sf=SFSymbol.named('checkmark.square.fill');sf.applyFont(Font.boldSystemFont(17));
    const i=stack.addImage(sf.image);i.imageSize=new Size(17,17);i.tintColor=colors.accent;
  }catch{label(stack,'✓',16,colors.accent,true)}
}
function capsule(stack,title,actionId,accessibility){
  if(compactLarge&&typeof stack.setAction==='function'){
    const c=stack.addStack();c.centerAlignContent();c.setPadding(3,8,3,8);c.cornerRadius=9;c.backgroundColor=colors.row;
    label(c,title,15,colors.ink,true);c.setAction(accessibility,{id:actionId});
  }else if(typeof stack.addButton==='function')stack.addButton(title,{id:actionId});
}
function itemControl(row,data,i,isSmall,compact=false){
  row.centerAlignContent();
  const checkable=data.canCheck&&i.id&&i.version&&!isSmall;
  if(compactLarge&&compact){
    row.cornerRadius=8;row.backgroundColor=colors.row;row.borderColor=colors.border;row.borderWidth=.5;row.setPadding(2,5,2,5);
    label(row,checkable?'□':'·',15,colors.green,true);row.addSpacer(4);
    if(checkable)row.setAction('Odškrtnout '+i.name,{id:actionId(data,i)});
  }else{
    if(checkable&&typeof row.addButton==='function'){row.addButton('✓',{id:actionId(data,i)})}else label(row,'○',12,colors.green,true);
    row.addSpacer(compact?3:4);
  }
  if(compact){
    const t=label(row,i.qty?i.name+' · '+i.qty:i.name,11,colors.ink);t.lineLimit=2;t.minimumScaleFactor=.78;
    row.addSpacer();
  }else{
    label(row,i.name,12);row.addSpacer();if(i.qty)label(row,i.qty,10,colors.muted);
  }
}
function build(data,error){
  const w=new ListWidget();w.backgroundColor=colors.paper;w.setPadding(isLarge?11:13,14,isLarge?10:12,14);w.refreshAfterDate=new Date(Date.now()+15*60*1000);w.url=WEB;
  const head=w.addStack();head.centerAlignContent();icon(head);head.addSpacer(5);label(head,'NaNákup',14,colors.ink,true);
  if(isLarge&&data){head.addSpacer(7);label(head,'·',12,colors.muted,true);head.addSpacer(5);label(head,data.label,12,colors.muted,true)}
  head.addSpacer();w.addSpacer(isLarge?6:7);
  if(!data){label(w,error==='NOT_PAIRED'?'Připoj widget':'Načtení se nezdařilo',15,colors.ink,true);w.addSpacer(5);const t=label(w,error==='NOT_PAIRED'?'Spusť skript v Scriptable.':'Zkontroluj připojení.',12,colors.muted);t.lineLimit=2;w.addSpacer();return w}
  w.url=WEB+'?seznam='+encodeURIComponent(data.id);
  const isSmall=family==='small', isMedium=family==='medium';
  const body=w.addStack(); if(isMedium)body.centerAlignContent();else body.layoutVertically();
  if(!isLarge){
    const summary=body.addStack();summary.layoutVertically();if(isMedium)summary.size=new Size(104,0);
    label(summary,data.label,12,colors.muted,true);summary.addSpacer(2);
    const counter=summary.addStack();counter.bottomAlignContent();label(counter,data.items.length,isSmall?34:32,colors.green,true);counter.addSpacer(5);label(counter,'zbývá',11,colors.muted);
    body.addSpacer(isMedium?9:4);
  }
  const rows=body.addStack();rows.layoutVertically();
  const pages=pageCount(data),page=isSmall?0:getPage(data);if(!isSmall)setPage(data,page);
  if(data.items.length===0){label(rows,'Všechno nakoupeno ✓',12,colors.green,true)}
  else {
    const visible=data.items.slice(page*pageSize,(page+1)*pageSize);
    if(isLarge){
      const width=largeColumnWidth();
      for(let i=0;i<Math.min(largeRows,visible.length);i++){
        const pair=rows.addStack();pair.layoutHorizontally();pair.centerAlignContent();
        const left=pair.addStack();left.size=new Size(width,compactLarge?27:0);itemControl(left,data,visible[i],false,true);
        pair.addSpacer(8);
        const right=pair.addStack();right.size=new Size(width,compactLarge?27:0);
        if(visible[i+largeRows])itemControl(right,data,visible[i+largeRows],false,true);else right.addSpacer();
        rows.addSpacer(2);
      }
    }else for(const i of visible){itemControl(rows.addStack(),data,i,isSmall);rows.addSpacer(2)}
  }
  w.addSpacer();const footer=w.addStack();footer.centerAlignContent();label(footer,new Date(data.time).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'}),9,colors.muted);
  if(isLarge){footer.addSpacer(6);label(footer,data.items.length,12,colors.green,true);footer.addSpacer(3);label(footer,'zbývá',9,colors.muted)}
  footer.addSpacer();
  if(error==='CHECK_FAILED'){label(footer,'Nepodařilo se odškrtnout',9,'#a2294e',true);footer.addSpacer(3)}
  else if(!isSmall&&pages>1&&(typeof footer.addButton==='function'||compactLarge)){
    capsule(footer,'‹',pageAction(data,(page+pages-1)%pages),'Předchozí stránka');footer.addSpacer(4);
    label(footer,(page+1)+'/'+pages,11,colors.muted,true);footer.addSpacer(4);
    capsule(footer,'›',pageAction(data,(page+1)%pages),'Další stránka');
  }else if(!isSmall)label(footer,'Otevřít ↗',9,colors.muted,true);
  if(compactLarge){footer.addSpacer(5);capsule(footer,'↻',JSON.stringify(['refresh',data.id]),'Obnovit seznam')}
  else if(typeof footer.addRefreshButton==='function'&&!isSmall){footer.addSpacer(5);footer.addRefreshButton('↻')}return w;
}
let account=stored(),data=null,error='NOT_PAIRED';
try{
  if(!account&&!config.runsInWidget)account=await createAccount();
  if(account){account=await renew(account);data=await readList(account);
    if(config.runsInWidget && typeof args!=='undefined' && args.widgetAction){
      try{if(!handlePage(data,args.widgetAction)&&await performCheck(account,data,args.widgetAction))data=await readList(account)}
      catch{error='CHECK_FAILED';try{data=await readList(account)}catch{data=null}}
    }
  }
}catch(e){error=e.message==='NOT_PAIRED'?'NOT_PAIRED':e.message;}
if(!config.runsInWidget&&!data){
  const dialog=new Alert();dialog.title='NaNákup – widget';
  if(account&&error==='NOT_PAIRED'){
    dialog.message='Zařízení • '+account.uid.slice(-5)+'\nPřipojení zatím nebylo rozpoznáno. Zkopíruj kód a vlož ho v NaNákup → vybraný seznam → ⋮ → Widget na iPhone. Jestli je stejná koncovka už připojena, pošli snímek této zprávy.';
    dialog.addAction('Zkopírovat kód');dialog.addCancelAction('Později');if((await dialog.presentAlert())===0)Pasteboard.copyString(account.uid);
  }else if(!account&&/OPERATION_NOT_ALLOWED/.test(error)) {dialog.message='Widget zatím není aktivovaný na serveru NaNákup.';dialog.addAction('OK');await dialog.presentAlert()}
  else {dialog.message='Připojení se nepodařilo. '+(account?'Zařízení • '+account.uid.slice(-5)+'\n':'')+'Zkus to později.';dialog.addAction('OK');await dialog.presentAlert()}
}
const widget=build(data,error);
if(config.runsInWidget){Script.setWidget(widget)}else if(data){await widget.presentMedium()}
Script.complete();
