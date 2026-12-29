import {PDF_MAX_BYTES,parsePdfLines,type PdfImportResult} from './pdf-import'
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
    await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,preserve_interword_spaces:'1'})
    const {data}=await worker.recognize(canvas)
    const result=parsePdfLines(data.text.split(/\r?\n/).map(line=>line.replace(/(\d)\s+\|\s*$/, '$1 l')))
    if(!result.items.length)throw new Error('Na fotce nebyly rozpoznány položky. Vyfoť text ostřeji nebo vlož ručně.')
    return {...result,warnings:['Rozpoznání fotky může obsahovat chyby. Zkontroluj všechny názvy a množství před uložením.',...result.warnings.filter(w=>!w.startsWith('Obecné PDF'))]}
  }finally{await worker.terminate()}
}
