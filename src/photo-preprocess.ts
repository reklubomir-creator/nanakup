/** Extract blue/green handwriting (incl. turquoise ink on warm surfaces) locally.
 * Ignore tiny/noisy masks and masks covering most of the picture. */
export function coolInkMask(data:Uint8ClampedArray,width:number,height:number){
  const pixels=new Uint8ClampedArray(data.length)
  let minX=width,minY=height,maxX=-1,maxY=-1,count=0
  for(let i=0;i<width*height;i++){
    const o=i*4,r=data[o],g=data[o+1],b=data[o+2]
    const ink=g-r>16&&b-r>8
    const v=ink?0:255
    pixels[o]=pixels[o+1]=pixels[o+2]=v;pixels[o+3]=255
    if(ink){const x=i%width,y=Math.floor(i/width);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);count++}
  }
  if(count<width*height*.001||count>width*height*.4||maxX-minX<20||maxY-minY<20)return null
  return {pixels,left:minX,top:minY,width:maxX-minX+1,height:maxY-minY+1}
}
