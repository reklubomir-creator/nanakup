// Variables used by Scriptable.
// icon-color: deep-purple; icon-glyph: shopping-basket;
// NaNákup widget v1.4 – dedicated scoped account, never Google credentials.
const KEY = 'NaNakup.widget.v1';
const API_KEY = 'AIzaSyD6oymOGCwCPiMPyNVgJc3S6x6pwb89kA8'; // public Firebase client ID
const BASE = 'https://firestore.googleapis.com/v1/projects/nanakup-eab4d/databases/(default)/documents';
const WEB = 'https://nanakup.lubarek.cz/';
const colors = {ink:'#29234c', paper:'#fffdf8', muted:'#635e71', accent:'#f3c66a', green:'#26754a'};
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
const pageSize=family==='small'?1:family==='medium'?3:isLarge?10:5;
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
function label(stack,str,size,color=colors.ink,bold=false){const t=stack.addText(String(str));t.font=bold?Font.boldSystemFont(size):Font.systemFont(size);t.textColor=new Color(color);t.lineLimit=1;t.minimumScaleFactor=.65;return t}
function largeColumnWidth(){
  let width=375;
  try{const screen=Device.screenSize();width=Device.isPad()?350:Math.min(screen.width,screen.height)}catch{}
  return Math.max(108,Math.min(155,Math.floor((width-86)/2)));
}
function itemControl(row,data,i,isSmall,compact=false){
  row.centerAlignContent();
  if(data.canCheck&&i.id&&i.version&&typeof row.addButton==='function'&&!isSmall){row.addButton('✓',{id:actionId(data,i)})}else label(row,'○',12,colors.green,true);
  row.addSpacer(compact?3:4);
  if(compact){
    const t=label(row,i.qty?i.name+' · '+i.qty:i.name,11,colors.ink);t.lineLimit=2;t.minimumScaleFactor=.78;
    row.addSpacer();
  }else{
    label(row,i.name,12);row.addSpacer();if(i.qty)label(row,i.qty,10,colors.muted);
  }
}
function build(data,error){
  const w=new ListWidget();w.backgroundColor=new Color(colors.paper);w.setPadding(13,14,12,14);w.refreshAfterDate=new Date(Date.now()+15*60*1000);w.url=WEB;
  const head=w.addStack();head.centerAlignContent();const mark=head.addStack();mark.backgroundColor=new Color(colors.accent);mark.cornerRadius=7;mark.setPadding(3,5,3,5);label(mark,'✓',13,colors.ink,true);head.addSpacer(6);label(head,'NaNákup',14,colors.ink,true);head.addSpacer();
  w.addSpacer(7);
  if(!data){label(w,error==='NOT_PAIRED'?'Připoj widget':'Načtení se nezdařilo',15,colors.ink,true);w.addSpacer(5);const t=label(w,error==='NOT_PAIRED'?'Spusť skript v Scriptable.':'Zkontroluj připojení.',12,colors.muted);t.lineLimit=2;w.addSpacer();return w}
  w.url=WEB+'?seznam='+encodeURIComponent(data.id);
  const isSmall=family==='small', isMedium=family==='medium';
  const body=w.addStack(); if(isMedium)body.centerAlignContent();else body.layoutVertically();
  const summary=body.addStack();if(isLarge){summary.layoutHorizontally();summary.centerAlignContent()}else summary.layoutVertically();
  if(isMedium)summary.size=new Size(104,0);
  label(summary,data.label,12,colors.muted,true);if(isLarge)summary.addSpacer();else summary.addSpacer(2);
  const counter=summary.addStack();counter.bottomAlignContent();label(counter,data.items.length,isSmall?34:isLarge?24:32,colors.green,true);counter.addSpacer(5);label(counter,'zbývá',11,colors.muted);
  body.addSpacer(isMedium?9:4);const rows=body.addStack();rows.layoutVertically();
  const pages=pageCount(data),page=isSmall?0:getPage(data);if(!isSmall)setPage(data,page);
  if(data.items.length===0){label(rows,'Všechno nakoupeno ✓',12,colors.green,true)}
  else {
    const visible=data.items.slice(page*pageSize,(page+1)*pageSize);
    if(isLarge){
      const width=largeColumnWidth();
      for(let i=0;i<Math.min(5,visible.length);i++){
        const pair=rows.addStack();pair.layoutHorizontally();pair.centerAlignContent();
        const left=pair.addStack();left.size=new Size(width,0);itemControl(left,data,visible[i],false,true);
        pair.addSpacer(8);
        const right=pair.addStack();right.size=new Size(width,0);
        if(visible[i+5])itemControl(right,data,visible[i+5],false,true);else right.addSpacer();
        rows.addSpacer(2);
      }
    }else for(const i of visible){itemControl(rows.addStack(),data,i,isSmall);rows.addSpacer(2)}
  }
  w.addSpacer();const footer=w.addStack();footer.centerAlignContent();label(footer,new Date(data.time).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'}),9,colors.muted);footer.addSpacer();if(error==='CHECK_FAILED'){label(footer,'Nepodařilo se odškrtnout',9,'#a2294e',true);footer.addSpacer(3)}else if(!isSmall&&pages>1&&typeof footer.addButton==='function'){
    footer.addButton('‹',{id:pageAction(data,(page+pages-1)%pages)});footer.addSpacer(4);
    label(footer,(page+1)+'/'+pages,11,colors.muted,true);footer.addSpacer(4);
    footer.addButton('›',{id:pageAction(data,(page+1)%pages)});
  }else if(!isSmall)label(footer,'Otevřít ↗',9,colors.muted,true);
  if(typeof footer.addRefreshButton==='function'&&!isSmall){footer.addSpacer(5);footer.addRefreshButton('↻')}return w;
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
