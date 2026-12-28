export const listTypes = ['shopping','reminders','packing'] as const
export type ListType = typeof listTypes[number]
export const listTypeLabels: Record<ListType,{label:string;placeholder:string;quantity:string;remaining:string;complete:string;done:string;clear:string;empty:string;merge:string}> = {
  shopping:{label:'Nákup',placeholder:'Co koupit?',quantity:'Množství',remaining:'k nákupu',complete:'Vše nakoupeno',done:'Nakoupeno',clear:'Smazat všechny nakoupené položky?',empty:'Přidej první položku.',merge:'Sloučit množství'},
  reminders:{label:'Připomínky',placeholder:'Co udělat?',quantity:'Poznámka',remaining:'k vyřízení',complete:'Vše hotovo',done:'Hotovo',clear:'Smazat všechny hotové připomínky?',empty:'Přidej první připomínku.',merge:'Sloučit poznámky'},
  packing:{label:'Balení',placeholder:'Co sbalit?',quantity:'Množství',remaining:'ke sbalení',complete:'Vše sbaleno',done:'Sbaleno',clear:'Smazat všechny sbalené položky?',empty:'Přidej první věc ke sbalení.',merge:'Sloučit množství'},
}
export function effectiveListType(list:{name:string;type?:unknown}):ListType {
  if (listTypes.includes(list.type as ListType)) return list.type as ListType
  const title = list.name.toLocaleLowerCase('cs').trim().replace(/\s+/g,' ')
  return title === 'sbalit s sebou' ? 'packing' : 'shopping'
}
export function remainingText(type:ListType,count:number):string {
  const labels=listTypeLabels[type]
  if (!count) return labels.complete
  const noun=type==='reminders'?(count===1?'připomínka':count<5?'připomínky':'připomínek'):(count===1?'položka':count<5?'položky':'položek')
  return count+' '+noun+' '+labels.remaining
}
export function countOpenItems(items:readonly {done?:boolean}[]):number {
  return items.filter(item=>!item.done).length
}

// Select only items with a different check state; leave room for the push actor write.
export function itemStateBatches<T extends {id:string;done?:boolean}>(items:readonly T[],targetDone:boolean):string[][] {
  const ids=[...new Set(items.filter(item=>Boolean(item.done)!==targetDone).map(item=>item.id))]
  const batches:string[][]=[]
  for(let i=0;i<ids.length;i+=400) batches.push(ids.slice(i,i+400))
  return batches
}
