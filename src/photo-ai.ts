import {auth} from './db'
import {parseShoppingText} from './import-material'
import {PDF_MAX_BYTES,type PdfImportResult} from './pdf-import'
const endpoint='https://nanakup.rek-lubomir.workers.dev/ocr'
const maxBytes=1500000
/** Resize and remove EXIF metadata locally before the explicitly requested AI upload. */
export async function makePhotoJpeg(file:Blob):Promise<Blob>{
 if(!file.size||file.size>PDF_MAX_BYTES)throw new Error('Zvol platnou fotku do 20 MB.')
 const url=URL.createObjectURL(file)
 try{
  const img=new Image();img.src=url;await img.decode()
  if(!img.naturalWidth||!img.naturalHeight)throw new Error('Neplatný obrázek.')
  let scale=Math.min(1,1500/Math.max(img.naturalWidth,img.naturalHeight))
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  if(!ctx)throw new Error('Fotku nelze zpracovat.')
  for(let i=0;i<4;i++){
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
   const result=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',.9-i*.1))
   if(result&&result.size<=maxBytes)return result
   scale*=.75
  }
  throw new Error('Fotka je příliš velká.')
 }finally{URL.revokeObjectURL(url)}
}
export async function readAiPhoto(file:Blob,report:(s:string)=>void):Promise<PdfImportResult>{
 const user=auth.currentUser
 if(!user)throw new Error('Přihlas se do NaNákup.')
 if(!navigator.onLine)throw new Error('AI rozpoznávání vyžaduje internet.')
 report('Připravuji fotku…')
 const image=await makePhotoJpeg(file),token=await user.getIdToken()
 report('AI čte fotku…')
 const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),90000)
 try{
  const res=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/jpeg'},body:image,signal:controller.signal,cache:'no-store',credentials:'omit'})
  const result=await res.json().catch(()=>({}))
  if(!res.ok)throw new Error(typeof result.error==='string'?result.error:'AI rozpoznávání není dostupné.')
  if(typeof result.text!=='string')throw new Error('AI nevrátila text.')
  const rawText=result.text.split(/\r?\n/).map((line:string)=>line.replace(/\s*;\s*$/,'')).join('\n')
  const parsed=parseShoppingText(rawText)
  return {...parsed,rawText,manualReview:true,warnings:['AI se může splést, především u rukopisu. Zkontroluj a zaškrtni správné položky.']}
 }finally{window.clearTimeout(timeout)}
}
