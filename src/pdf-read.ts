import { PDF_MAX_BYTES, PDF_MAX_PAGES, parsePdfLines, textPiecesToLines, type PdfImportResult } from './pdf-import'
/** PDF.js is loaded only when a PDF is selected. The local worker processes the file on the device. */
export async function readPdf(file:File):Promise<PdfImportResult>{
  if(file.size>PDF_MAX_BYTES)throw new Error('PDF je příliš velké (max. 20 MB).')
  if(file.size===0)throw new Error('PDF je prázdné.')
  const {getDocument,GlobalWorkerOptions}=await import('pdfjs-dist/legacy/build/pdf.mjs')
  const {default:workerUrl}=await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
  GlobalWorkerOptions.workerSrc=workerUrl
  const loading=getDocument({data:new Uint8Array(await file.arrayBuffer()),useSystemFonts:true,disableFontFace:true})
  try{
    const pdf=await loading.promise
    if(pdf.numPages>PDF_MAX_PAGES)throw new Error('PDF má více než 30 stran. Rozděl ho prosím na menší soubory.')
    const lines:string[]=[]
    for(let i=1;i<=pdf.numPages;i++){
      const page=await pdf.getPage(i)
      const content=await page.getTextContent()
      lines.push(...textPiecesToLines(content.items.filter(item=>'str' in item)))
      page.cleanup()
    }
    if(!lines.some(line=>line.trim()))throw new Error('PDF neobsahuje čitelný text. Naskenované obrázkové PDF zatím neumíme načíst.')
    const result=parsePdfLines(lines)
    if(!result.items.length)throw new Error('V PDF se nepodařilo rozpoznat položky seznamu.')
    return result
  }catch(error){
    if(error instanceof Error&&error.name==='PasswordException')throw new Error('PDF je chráněné heslem. Použij odemčenou kopii.')
    throw error
  }finally{await loading.destroy().catch(()=>{})}
}
