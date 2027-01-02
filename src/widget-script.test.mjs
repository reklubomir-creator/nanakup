import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/nanakup-widget.js',import.meta.url),'utf8');
const a={uid:'a'.repeat(28),refresh:'refresh-fixture',id:'id-fixture',expires:Date.now()+3600000};
async function run({account=a,denied=false,items=true,family='medium',background=true}={}){
 const calls=[],texts=[];let widget,copied,preview;
 class Stack{addStack(){return new Stack()}addSpacer(){}centerAlignContent(){}bottomAlignContent(){}setPadding(){} addText(t){texts.push(t);return {}}}
 class Request{constructor(url){this.url=url}async loadJSON(){calls.push({url:this.url,method:this.method,body:this.body,headers:this.headers});this.response={statusCode:200};if(this.url.includes('accounts:signUp'))return{localId:a.uid,refreshToken:a.refresh,idToken:a.id,expiresIn:'3600'};if(this.url.includes('securetoken'))return{user_id:a.uid,refresh_token:a.refresh,id_token:a.id,expires_in:3600};if(this.url.includes('/widgetLinks/')){if(denied){this.response.statusCode=403;return{error:{message:'Missing or insufficient permissions.'}}}return{fields:{listId:{stringValue:'example-list'},label:{stringValue:'Běžný nákup'}}}};if(this.url.includes(':runQuery'))return items?[{document:{fields:{name:{stringValue:'Mléko'},qty:{stringValue:'2 l'},rank:{integerValue:'1'}}}},{document:{fields:{name:{stringValue:'Chléb'},qty:{stringValue:'1 ks'},rank:{integerValue:'0'}}}}]:[{readTime:'...'}];throw Error('unexpected URL')}}
 const keychain=new Map();if(account)keychain.set('NaNakup.widget.v1',JSON.stringify(account));
 class Alert{addAction(){}addCancelAction(){}async presentAlert(){return 0}}
 class ListWidget extends Stack{async presentMedium(){preview=true}}
 await vm.runInNewContext('(async()=>{'+source+'})()',{Date,JSON,Number,Array,String,encodeURIComponent,config:{widgetFamily:family,runsInWidget:background},Keychain:{contains:k=>keychain.has(k),get:k=>keychain.get(k),set:(k,v)=>keychain.set(k,v)},ListWidget,Request,Alert,Color:class Color{},Font:{systemFont(){},boldSystemFont(){}},Pasteboard:{copyString(v){copied=v}},Script:{setWidget(w){widget=w},complete(){}}});
 return {calls,texts,widget,copied,preview};
}
test('chosen list uses read-only query and shows count, names and direct URL',async()=>{const r=await run();assert.equal(r.calls.length,2);assert.equal(r.calls[1].method,'POST');const body=JSON.parse(r.calls[1].body);assert.equal(body.structuredQuery.where.fieldFilter.value.booleanValue,false);assert.equal(r.calls[1].headers.Authorization,'Bearer id-fixture');assert.equal(r.widget.url,'https://nanakup.lubarek.cz/?seznam=example-list');assert(r.texts.includes('2'));assert(r.texts.includes('Mléko'));assert(r.texts.includes('Chléb'))});
test('no data after revoke',async()=>{const r=await run({denied:true});assert.equal(r.calls.length,1);assert(r.texts.includes('Připoj widget'));assert(!r.texts.includes('Mléko'))});
test('empty list has no fake remaining items',async()=>{const r=await run({items:false});assert(r.texts.includes('0'));assert(r.texts.includes('Všechno nakoupeno ✓'))});
test('widget never creates identity in background',async()=>{const r=await run({account:null});assert.equal(r.calls.length,0);assert(r.texts.includes('Připoj widget'))});
test('manual first run creates separate identity and copies identifier only',async()=>{const r=await run({account:null,denied:true,background:false});assert.equal(r.calls.length,2);assert(r.calls[0].url.includes('accounts:signUp'));assert.equal(r.copied,a.uid);assert(!r.copied.includes('refresh'))});
test('expired token refresh uses same UID',async()=>{const r=await run({account:{...a,expires:0}});assert.equal(r.calls.length,3);assert(r.calls[0].url.includes('securetoken'));assert(r.calls[0].body.includes('refresh_token='))});
