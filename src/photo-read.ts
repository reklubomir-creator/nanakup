import {PDF_MAX_BYTES,type PdfImportResult} from './pdf-import'
import {coolInkMask} from './photo-preprocess'
import {parseShoppingText} from './import-material'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

const asset = (url:string)=>new URL(url,window.location.href).href
async function imageCanvas(file:Blob):Promise<HTMLCanvasElement>{
  const url=URL.createObjectURL(file)
  try {
    const img=new Image()
    img.src=url
    await img.decode()
    if(!img.naturalWidth||!img.naturalHeight)throw new Error('Neplatný obrázek.')
    const ratio=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio))
    canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio))
    const ctx=canvas.getContext('2d')
    if(!ctx)throw new Error('Obrázek nebylo možné zpracovat.')
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    return canvas
  }catch{throw new Error('Fotku se nepodařilo načíst. Zkus JPG, PNG nebo snímek obrazovky.')}
  finally{URL.revokeObjectURL(url)}
}
/** The OCR engine and language models are downloaded from the same web app; no image leaves the browser. */
export async function readPhoto(file:Blob,onProgress:(value:string)=>void):Promise<PdfImportResult>{
  if(file.size>PDF_MAX_BYTES)throw new Error('Fotka je příliš velká (max. 20 MB).')
  if(!file.size)throw new Error('Fotka je prázdná.')
  const canvas=await imageCanvas(file)
  onProgress('Připravuji rozpoznávání češtiny a angličtiny…')
  const {createWorker,OEM,PSM}=await import('tesseract.js')
  let rejectInitialization:(reason:Error)=>void=()=>{}
  const failure=new Promise<never>((_,reject)=>{rejectInitialization=reject})
  let timeout:number|undefined
  const pending=createWorker('ces+eng',OEM.LSTM_ONLY,{
    langPath:asset(import.meta.env.BASE_URL+'ocr/'),
    workerPath:asset(workerUrl),corePath:asset(coreUrl),workerBlobURL:false,cacheMethod:'none',
    errorHandler:()=>rejectInitialization(new Error('Rozpoznávání textu se nepodařilo spustit. Zkus import znovu.')),
    logger:message=>{if(message.status==='recognizing text')onProgress('Rozpoznávám text… '+Math.round(message.progress*100)+' %')}
  })
  const deadline=new Promise<never>((_,reject)=>{timeout=window.setTimeout(()=>reject(new Error('Rozpoznávání se nenačetlo včas. Zkus import znovu.')),90000)})
  let worker:Awaited<typeof pending>
  try{worker=await Promise.race([pending,failure,deadline])}
  catch(error){void pending.then(value=>value.terminate()).catch(()=>{});throw error}
  finally{window.clearTimeout(timeout)}
  try{
    const run=async(image:HTMLCanvasElement,mode:import('tesseract.js').PSM)=>{
      await worker.setParameters({tessedit_pageseg_mode:mode,preserve_interword_spaces:'1'})
      const {data}=await worker.recognize(image)
      const text=data.text.trim()
      return {text,confidence:data.confidence,parsed:parseShoppingText(text.replace(/(\d)\s+\|\s*$/gm,'$1 l'))}
    }
    let best=await run(canvas,PSM.AUTO)
    if(!best.parsed.items.length||best.confidence<65){
      onProgress('Zkouším zvýraznit rukopis a rozpoznat jednotlivé řádky…')
      const ctx=canvas.getContext('2d',{willReadFrequently:true})!
      const mask=coolInkMask(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
      let enhanced:HTMLCanvasElement=canvas
      if(mask){
        const full=document.createElement('canvas');full.width=canvas.width;full.height=canvas.height
        full.getContext('2d')!.putImageData(new ImageData(mask.pixels,canvas.width,canvas.height),0,0)
        enhanced=document.createElement('canvas')
        const border=24;enhanced.width=mask.width+border*2;enhanced.height=mask.height+border*2
        const e=enhanced.getContext('2d')!;e.fillStyle='#fff';e.fillRect(0,0,enhanced.width,enhanced.height)
        e.drawImage(full,mask.left,mask.top,mask.width,mask.height,border,border,mask.width,mask.height)
      }
      const second=await run(enhanced,PSM.SINGLE_BLOCK)
      if(second.parsed.items.length&&(!best.parsed.items.length||second.confidence>best.confidence))best=second
      else if(!best.text&&second.text)best=second
    }
    const review=best.confidence<65
    return {...best.parsed,rawText:best.text,manualReview:review,warnings:[
      !best.parsed.items.length?'Text se nepodařilo spolehlivě přečíst. Fotku máš nahoře, přepiš položky do pole a dej Rozpoznat text.':
      review?'Rukopis je nejistý. Oprav názvy a množství a zaškrtni pouze správné řádky.':'Rozpoznání fotky může obsahovat chyby. Zkontroluj všechny názvy a množství před uložením.',
      ...best.parsed.warnings.filter(w=>!w.startsWith('Obecné PDF'))]}
  }finally{await worker.terminate()}
}
