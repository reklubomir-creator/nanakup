/** Pure text-to-checklist parser. Never sends file contents to a server. */
export type PdfItem = { name: string; qty: string }
export type PdfImportResult = { items: PdfItem[]; format: 'receipt'|'list'; warnings: string[]; rawText?: string; manualReview?: boolean }
export const PDF_MAX_ITEMS = 150
export const PDF_MAX_BYTES = 20 * 1024 * 1024
export const PDF_MAX_PAGES = 30
const tidy = (s:string) => s.replace(/[\u00a0\u202f]/g,' ').replace(/\s+/g,' ').trim()
const number = (s:string) => Number(s.replace(',', '.'))
const displayNumber = (n:number) => Number(n.toFixed(3)).toString().replace('.', ',')
// Clipboard may contain the price column as a separate line; never import money as a product.
const priceOnly = /^(?:[\d\s.,]+\s*(?:Kč|CZK|€)(?:\s*\/\s*(?:kg|g|l|ml|ks))?\s*)+$/i
type QuantityPart={value:number;unit:string}
/** One PDF clipboard line can contain several weighed packages before the total-price column.
 * Accept just complete quantity × price terms and intervening money, never product text. */
function receiptQuantityParts(line:string):QuantityPart[]{
  const pattern=/([\d]+(?:[.,]\d+)?)\s*(kg|g|l|ml|ks)?\s*[×x]\s*[\d\s.,]+\s*(?:Kč|CZK|€)(?:\s*\/\s*(?:kg|g|l|ml|ks))?/gi
  const parts:QuantityPart[]=[]
  let end=0
  for(const match of line.matchAll(pattern)){
    const gap=line.slice(end,match.index).trim()
    if((!parts.length&&match.index!==0)||(gap&&!priceOnly.test(gap)))return []
    const value=number(match[1])
    if(!Number.isFinite(value)||value<=0)return []
    parts.push({value,unit:match[2]?.toLowerCase()||'ks'})
    end=match.index+match[0].length
  }
  const tail=line.slice(end).trim()
  return parts.length&&(!tail||priceOnly.test(tail))?parts:[]
}
const receiptNoise = /^(?:účtenka|faktura|dodací list|rohlík\.cz|\d+\s+z\s+\d+|\d{1,2}:\d{2})$/i
const deliveredStart = /^Doručené položky\s*$/i
const deliveredEnd = /^(Doprava a platba|Doprava\b|Spropitné\b|Cena celkem\b|Zákazník\b|Dodavatel\b|Způsob úhrady\b)/i
const header = /^(nákupní seznam|seznam (nákupu|položek)|připomínky|seznam věcí|dodací list|doručené položky|položky|shopping list|checklist|strana\s+\d+|page\s+\d+)[:\s]*$/i
const skipSummary = /^(?:\*+|\d+\s*\/\s*\d+|objednávka\b.*|(?:celkem|součet|mezisoučet|doprava|spropitné|platba|DPH|sleva|zákazník|dodavatel|bankovní spojení|číslo účtu)\s*[:\-]?.*)$/i
export function parsePdfLines(raw: readonly string[]): PdfImportResult {
  const lines=raw.map(tidy).filter(Boolean)
  const warnings:string[]=[]
  const result:PdfItem[]=[]
  const start=lines.findIndex(line=>deliveredStart.test(line))
  // A copied selection often starts directly with the first product, omitting the receipt heading.
  // Detect repeated quantity × price lines, or a single complete product/price pair.
  const quantityLines=lines.filter(line=>receiptQuantityParts(line).length>0)
  const lastNonPrice=lines.filter(line=>!priceOnly.test(line)).at(-1)||''
  const headerlessReceipt=start<0 && (quantityLines.length>=2 || (quantityLines.length===1 && lines.length>=2 && receiptQuantityParts(lastNonPrice).length>0 && lines.slice(0,-1).some(line=>/\p{L}/u.test(line)&&!priceOnly.test(line))))
  if (start>=0||headerlessReceipt) {
    let names:string[]=[], qtyParts:QuantityPart[]=[]
    const flush=()=>{
      if (!qtyParts.length) { names=[]; return }
      const name=names.join(' ')
      if (name){
        const groups = new Map<string,{sum:number;count:number}>()
        for(const part of qtyParts){
          const group=groups.get(part.unit)||{sum:0,count:0};groups.set(part.unit,{sum:group.sum+part.value,count:group.count+1})
        }
        let qty=[...groups].map(([unit,g])=>displayNumber(g.sum)+' '+unit).join(' + ')
        // A weighted receipt can contain several separately weighed packages.
        if (qtyParts.length>1&&groups.size===1&&qtyParts[0].unit==='kg') qty=qtyParts.length+' balení, '+qty
        result.push({name,qty})
      }
      names=[];qtyParts=[]
    }
    for (const line of lines.slice(start+1)){
      if (deliveredEnd.test(line)) break
      if (deliveredStart.test(line)||header.test(line)||priceOnly.test(line)||receiptNoise.test(line)) continue
      if (skipSummary.test(line)) {if(qtyParts.length)flush();else names=[];continue}
      const parts=receiptQuantityParts(line)
      if (parts.length) {
        if (names.length)qtyParts.push(...parts)
        continue
      }
      // A damaged quantity/price row is never allowed to contaminate the next product.
      if(/^\d/.test(line)&&/[×x]/i.test(line)&&/(?:Kč|CZK|€)/i.test(line)){
        if(names.length&&!qtyParts.length)result.push({name:names.join(' '),qty:''})
        flush();if(!warnings.some(w=>w.startsWith('Některé množství')))warnings.push('Některé množství nebylo možné přečíst. Zkontroluj položky bez množství.')
        continue
      }
      if(qtyParts.length)flush()
      names.push(line)
    }
    flush()
    if(result.length){
      if(headerlessReceipt)warnings.push('Rozpoznána zkopírovaná účtenka. Ceny jsou vynechány, množství odpovídají údajům o nákupu.')
      return bound(result,'receipt',warnings)
    }
    warnings.push('Dodací list má jiný formát. Zkontroluj ruční výběr řádků.')
    // Do not turn receipt customer/payment information into generic candidates.
    return {items:[],format:'receipt',warnings}
  }
  for(const line of lines){
    const value = line.replace(/^\s*(?:[☐☑✓✔•●◦▪‣]|\[\s*[xX]?\s*\]|[-–—])\s*/u,'').trim()
    if (!value || header.test(value)||receiptNoise.test(value)||skipSummary.test(value)||!/[\p{L}]/u.test(value)||priceOnly.test(value)||receiptQuantityParts(value).length>0)continue
    // Explicit separators are preferable to guessing units from a package size.
    let m = /^(.+?)\s+(?:[·|;]|[–—])\s*(.+)$/.exec(value)
    if(m){result.push({name:m[1].trim(),qty:m[2].trim()});continue}
    m=/^(\d+(?:[.,]\d+)?\s*(?:ks|kg|g|l|ml|balení)?)\s*[×x]\s+(.+)$/i.exec(value)
    if (m){result.push({name:m[2].trim(),qty:m[1].trim()});continue}
    m=/^(.+?)\s+(\d+(?:[.,]\d+)?\s*(?:ks|kg|g|l|ml|balení))$/i.exec(value)
    if (m){result.push({name:m[1].trim(),qty:m[2].trim()});continue}
    result.push({name:value,qty:''})
  }
  if(result.length) warnings.push('Obecné PDF: zkontroluj rozpoznané řádky, názvy a množství. Žádné položky se neuloží bez potvrzení.')
  return bound(result,'list',warnings)
}
function bound(result:PdfItem[],format:PdfImportResult['format'],warnings:string[]):PdfImportResult{
  if(result.length>PDF_MAX_ITEMS) warnings.push('Zobrazeno prvních '+PDF_MAX_ITEMS+' položek. Delší dokument rozděl na více PDF.')
  const items=result.slice(0,PDF_MAX_ITEMS)
  if(items.some(item=>item.name.length>120||item.qty.length>80))warnings.push('Některé dlouhé řádky byly zkráceny. Uprav je před importem.')
  return {items:items.map(item=>({name:item.name.slice(0,120),qty:item.qty.slice(0,80)})),format,warnings}
}
type TextPiece={str:string;hasEOL?:boolean;transform?:number[];height?:number}
export function textPiecesToLines(pieces:readonly TextPiece[]):string[]{
  const lines:string[]=[]
  let current='', y:number|undefined
  const flush=()=>{if(current.trim())lines.push(current.trim());current='';y=undefined}
  for(const item of pieces){
    const nextY=item.transform?.[5]
    if(current.trim()&&y!==undefined&&nextY!==undefined&&Math.abs(nextY-y)>Math.max(2,(item.height||8)*.55))flush()
    if(item.str){
      // PDF.js usually supplies explicit whitespace; keep adjacent word fragments intact.
      current+=item.str
      if(nextY!==undefined)y=nextY
    }
    if(item.hasEOL)flush()
  }
  flush();return lines
}
