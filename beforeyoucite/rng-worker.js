'use strict';
/* RNG MATCH */
const library=/* STREAMS */;
const streams=library.streams.map((encoded,i)=>{
  const view=new DataView(Uint8Array.from(atob(encoded),x=>x.charCodeAt(0)).buffer);
  const values=Float64Array.from({length:library.length},(_,k)=>view.getFloat64(k*8,true));
  const n=library.generators.length;
  return {generator:library.generators[i%n],seed:library.seeds[Math.floor(i/n)],values};
});
self.onmessage=({data})=>self.postMessage(scanRng(data,streams));
