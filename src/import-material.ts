import {parsePdfLines,type PdfImportResult} from './pdf-import.ts'
export function materialKind(file:Pick<File,'name'|'type'>):'pdf'|'image'|'unknown'{
  if(file.type==='application/pdf'||/\.pdf$/i.test(file.name))return 'pdf'
  if(file.type.startsWith('image/')||/\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i.test(file.name))return 'image'
  return 'unknown'
}
export function parseShoppingText(text:string):PdfImportResult {
  const result=parsePdfLines(text.split(/\r?\n/))
  if(result.format==='list')result.items=result.items.map(item=>{
    if(item.qty)return item
    const m=/^(.+?\p{L})\s+(\d{1,3})$/u.exec(item.name)
    return m?{name:m[1],qty:m[2]}:item
  })
  return result
}
export function readPastedText(text:string):PdfImportResult {
  const result=parseShoppingText(text)
  if(!result.items.length)throw new Error('Ve vloženém textu jsem nenašel položky.')
  return {...result,warnings:result.warnings.map(value=>value.replace('Obecné PDF','Vložený text'))}
}
