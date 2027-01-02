import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/nanakup-widget.js',import.meta.url),'utf8');
const a={uid:'a'.repeat(28),refresh:'refresh-fixture',id:'id-fixture',expires:Date.now()+3600000};
async function run({account=a,denied=false,items=true,family='medium',background=true,canCheck=false,action=null,failCommit=false,extraItems=0,pageState=null,stackActions=true,screenWidth=375,isPad=false}={}){
 const calls=[],texts=[];let widget,copied,preview,checked=false;const actions=[];
 class Stack{addStack(){return new Stack()}addSpacer(){}centerAlignContent(){}layoutVertically(){}layoutHorizontally(){}bottomAlignContent(){}setPadding(){}addButton(t,o){texts.push(t);actions.push(o.id)}addRefreshButton(){} addText(t){texts.push(t);return {}}}
 if(stackActions)Stack.prototype.setAction=function(title,o){actions.push(o.id)};
 class Request{constructor(url){this.url=url;this._headers={}}get headers(){return {...this._headers}}set headers(value){this._headers={...value}}async loadJSON(){calls.push({url:this.url,method:this.method,body:this.body,headers:this.headers});this.response={statusCode:200};if(this.url.includes('accounts:signUp'))return{localId:a.uid,refreshToken:a.refresh,idToken:a.id,expiresIn:'3600'};if(this.url.includes('securetoken'))return{user_id:a.uid,refresh_token:a.refresh,id_token:a.id,expires_in:3600};if(this.url.includes('/widgetLinks/')){if(denied||this.headers.Authorization!=='Bearer '+a.id){this.response.statusCode=403;return{error:{message:'Missing or insufficient permissions.'}}}return{fields:{listId:{stringValue:'example-list'},label:{stringValue:'Běžný nákup'},canCheck:{booleanValue:canCheck}}}};if(this.url.includes(':commit')){if(failCommit){this.response.statusCode=409;return {error:{message:'conflict'}}}checked=true;return {writeResults:[{}]}};if(this.url.includes(':runQuery'))return items?[...(checked?[]:[{document:{name:'projects/demo/databases/(default)/documents/lists/example-list/items/milk',updateTime:'2027-01-02T09:00:00Z',fields:{name:{stringValue:'Mléko'},qty:{stringValue:'2 l'},rank:{integerValue:'1'}}}}]),{document:{name:'projects/demo/databases/(default)/documents/lists/example-list/items/bread',updateTime:'2027-01-02T09:00:00Z',fields:{name:{stringValue:'Chléb'},qty:{stringValue:'1 ks'},rank:{integerValue:'0'}}}},...Array.from({length:extraItems},(_,i)=>({document:{name:'projects/demo/databases/(default)/documents/lists/example-list/items/extra'+i,updateTime:'2027-01-02T09:00:00Z',fields:{name:{stringValue:'Položka '+i},rank:{integerValue:String(i+2)}}}}))]:[{readTime:'...'}];throw Error('unexpected URL')}}
 const keychain=new Map();if(pageState)keychain.set('NaNakup.widget.v1.page.'+family,JSON.stringify(pageState));if(account)keychain.set('NaNakup.widget.v1',JSON.stringify(account));
 class Alert{addAction(){}addCancelAction(){}async presentAlert(){return 0}}
 class ListWidget extends Stack{async presentMedium(){preview=true}}
 await vm.runInNewContext('(async()=>{'+source+'})()',{Date,JSON,Number,Array,String,encodeURIComponent,config:{widgetFamily:family,runsInWidget:background},args:{widgetAction:action},Keychain:{contains:k=>keychain.has(k),get:k=>keychain.get(k),set:(k,v)=>keychain.set(k,v)},ListWidget,Request,Alert,Device:{screenSize:()=>({width:screenWidth,height:900}),isPad:()=>isPad},Size:class Size{},Color:class Color{},Font:{systemFont(){},boldSystemFont(){}},Pasteboard:{copyString(v){copied=v}},Script:{setWidget(w){widget=w},complete(){}}});
 return {calls,texts,widget,copied,preview,actions,pageState:JSON.parse(keychain.get('NaNakup.widget.v1.page.'+family)||'null')};
}
test('chosen list uses read-only query and shows count, names and direct URL',async()=>{const r=await run();assert.equal(r.calls.length,2);assert.equal(r.calls[1].method,'POST');const body=JSON.parse(r.calls[1].body);assert.equal(body.structuredQuery.where.fieldFilter.value.booleanValue,false);assert.equal(r.calls[0].headers.Authorization,'Bearer id-fixture');assert.equal(r.calls[1].headers.Authorization,'Bearer id-fixture');assert.equal(r.calls[1].headers['Content-Type'],'application/json');assert.equal(r.widget.url,'https://nanakup.lubarek.cz/?seznam=example-list');assert(r.texts.includes('2'));assert(r.texts.includes('Mléko'));assert(r.texts.includes('Chléb'))});
test('no data after revoke',async()=>{const r=await run({denied:true});assert.equal(r.calls.length,1);assert(r.texts.includes('Připoj widget'));assert(!r.texts.includes('Mléko'))});
test('empty list has no fake remaining items',async()=>{const r=await run({items:false});assert(r.texts.includes('0'));assert(r.texts.includes('Všechno nakoupeno ✓'))});
test('widget never creates identity in background',async()=>{const r=await run({account:null});assert.equal(r.calls.length,0);assert(r.texts.includes('Připoj widget'))});
test('manual first run creates separate identity and copies identifier only',async()=>{const r=await run({account:null,denied:true,background:false});assert.equal(r.calls.length,2);assert(r.calls[0].url.includes('accounts:signUp'));assert.equal(r.copied,a.uid);assert(!r.copied.includes('refresh'))});
test('expired token refresh uses same UID',async()=>{const r=await run({account:{...a,expires:0}});assert.equal(r.calls.length,3);assert(r.calls[0].url.includes('securetoken'));assert(r.calls[0].body.includes('refresh_token='));assert.equal(r.calls[0].headers['Content-Type'],'application/x-www-form-urlencoded')});

const checkAction={id:JSON.stringify(['check','example-list','milk','2027-01-02T09:00:00Z'])};
test('active widget renders buttons bound to exact item and revision',async()=>{const r=await run({canCheck:true});assert(r.actions.includes(checkAction.id));assert.equal(r.calls.length,2)});
test('button sends only done:true and refreshes the list',async()=>{const r=await run({canCheck:true,action:checkAction});const commit=r.calls.find(c=>c.url.endsWith(':commit'));assert(commit);const w=JSON.parse(commit.body).writes[0];assert.deepEqual(w.update.fields,{done:{booleanValue:true}});assert.deepEqual(w.updateMask,{fieldPaths:['done']});assert.equal(w.currentDocument.updateTime,'2027-01-02T09:00:00Z');assert(r.texts.includes('1'));assert(!r.texts.includes('Mléko'));assert(r.texts.includes('Chléb'));});
test('read-only widget never writes even on a forged action',async()=>{const r=await run({canCheck:false,action:checkAction});assert(!r.calls.some(c=>c.url.endsWith(':commit')))});
test('stale versions or other list do not write',async()=>{for(const id of [JSON.stringify(['check','different-list','milk','2027-01-02T09:00:00Z']),JSON.stringify(['check','example-list','milk','2026-01-02T09:00:00Z'])]){const r=await run({canCheck:true,action:{id}});assert(!r.calls.some(c=>c.url.endsWith(':commit')))}});
test('failed write does not hide the item or change count',async()=>{const r=await run({canCheck:true,action:checkAction,failCommit:true});assert(r.texts.includes('Mléko'));assert(r.texts.includes('2'));assert(r.texts.includes('Nepodařilo se odškrtnout'))});

test('large widget fits 16 items and 3 pages for 38 items with stack actions',async()=>{
 const r=await run({family:'large',extraItems:36,canCheck:true});assert(r.texts.includes('1/3'));assert(r.texts.includes('38'));assert(r.texts.includes('Položka 13'));assert(!r.texts.includes('Položka 14'));
 assert.equal(r.actions.filter(x=>JSON.parse(x)[0]==='check').length,16);assert(r.texts.includes('□'));
 assert(r.texts.indexOf('Běžný nákup')<r.texts.indexOf('Mléko · 2 l'));assert(r.texts.indexOf('38')>r.texts.indexOf('Mléko · 2 l'));
 const next=JSON.stringify(['page','example-list','large',1]);assert(r.actions.includes(next));
 const r2=await run({family:'large',extraItems:36,canCheck:true,action:{id:next}});assert(r2.texts.includes('2/3'));assert(!r2.texts.includes('Mléko · 2 l'));assert(r2.texts.includes('Položka 14'));assert(r2.texts.includes('Položka 29'));assert.equal(r2.calls.length,2);
 const r3=await run({family:'large',extraItems:36,pageState:r2.pageState});assert(r3.texts.includes('2/3'));
 const r4=await run({family:'large',extraItems:36,canCheck:true,action:{id:JSON.stringify(['page','example-list','large',2])}});assert(r4.texts.includes('3/3'));assert(r4.texts.includes('Položka 35'));assert.equal(r4.actions.filter(x=>JSON.parse(x)[0]==='check').length,6);assert(r4.actions.includes(JSON.stringify(['page','example-list','large',0])));
});
test('large widget fallback preserves native buttons and 10 items',async()=>{
 const r=await run({family:'large',extraItems:36,canCheck:true,stackActions:false});assert(r.texts.includes('1/4'));assert.equal(r.actions.filter(x=>JSON.parse(x)[0]==='check').length,10);
});
test('compact row action still updates only done and refresh remains read-only',async()=>{
 const r=await run({family:'large',extraItems:30,canCheck:true,action:checkAction});assert(r.calls.some(x=>x.url.endsWith(':commit')));assert(!r.texts.includes('Mléko · 2 l'));
 const q=await run({family:'large',extraItems:30,canCheck:true,action:{id:JSON.stringify(['refresh','example-list'])}});assert.equal(q.calls.length,2);
 const ro=await run({family:'large',extraItems:30,canCheck:false});assert.equal(ro.actions.filter(x=>JSON.parse(x)[0]==='check').length,0);
});
test('read-only page navigation works without a write and clamps after list shrinks',async()=>{
 const r=await run({extraItems:5,action:{id:JSON.stringify(['page','example-list','medium',2])}});
 assert(r.texts.includes('3/3'));assert.equal(r.calls.length,2);assert(r.texts.includes('Položka 4'));
 const smaller=await run({extraItems:2,pageState:r.pageState});assert(smaller.texts.includes('2/2'));assert(smaller.texts.includes('Položka 1'));assert.equal(smaller.pageState.index,1);
});
test('page action for other list, family, or small widget is ignored',async()=>{
 for(const id of [JSON.stringify(['page','other-list','medium',1]),JSON.stringify(['page','example-list','large',1])]){
 const r=await run({extraItems:5,action:{id}});assert(r.texts.includes('1/3'));assert.equal(r.calls.length,2);}
 const small=await run({family:'small',extraItems:5,action:{id:JSON.stringify(['page','example-list','small',1])}});assert(!small.actions.length);assert(small.texts.includes('Chléb'));assert.equal(small.calls.length,2);
});

test('roomier iPhones fit 20 items while smaller widths retain safe capacities',async()=>{
 for(const [screenWidth,expected] of [[402,20],[430,20],[393,18],[375,16],[320,16]]){
   const r=await run({family:'large',screenWidth,extraItems:36,canCheck:true});
   const itemActions=r.actions.filter(x=>JSON.parse(x)[0]==='check');
   assert.equal(itemActions.length,expected);
   assert(r.texts.includes('1/'+Math.ceil(38/expected)));
 }
 const r=await run({family:'large',screenWidth:402,extraItems:28,canCheck:true,action:{id:JSON.stringify(['page','example-list','large',1])}});
 assert(r.texts.includes('2/2'));assert.equal(r.actions.filter(x=>JSON.parse(x)[0]==='check').length,10);
 const ipad=await run({family:'large',screenWidth:820,isPad:true,extraItems:36,canCheck:true});
 assert.equal(ipad.actions.filter(x=>JSON.parse(x)[0]==='check').length,16);
});
