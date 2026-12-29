import {mkdir,copyFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const dir=new URL('../public/ocr/',import.meta.url)
await mkdir(dir,{recursive:true})
for(const code of ['ces','eng']){
  await copyFile(fileURLToPath(new URL('../node_modules/@tesseract.js-data/'+code+'/4.0.0_best_int/'+code+'.traineddata.gz',import.meta.url)),fileURLToPath(new URL(code+'.traineddata.gz',dir)))
}
