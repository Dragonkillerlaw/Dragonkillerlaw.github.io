// Keep the source row numbers. Never compact a gap between observations.
export function rngTextColumns(input,format){
  const delimiter=format==='csv'?',':'\t',cols=[],rows=input.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  let count=0,limited=false;
  function columnName(n){
    let out='';
    for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;
    return out;
  }
  // The rest of a malformed or multiline record cannot safely be aligned by row.
  function parse(line){
    const cells=[];
    for(let i=0;i<=line.length;){
      if(cells.length===256)return null;
      let raw='';
      if(line[i]==='"'){
        i++;
        for(;;){
          const end=line.indexOf('"',i);
          if(end<0)return null;
          raw+=line.slice(i,end);i=end+1;
          if(line[i]!=='"')break;
          raw+='"';i++;
        }
        while(line[i]===' ')i++;
        if(i<line.length&&line[i]!==delimiter)return null;
      }else{
        let end=line.indexOf(delimiter,i);
        if(end<0)end=line.length;
        raw=line.slice(i,end);
        if(raw.includes('"'))return null;
        i=end;
      }
      cells.push(raw.trim());i++;
    }
    return cells;
  }
  for(let i=0;i<rows.length;i++){
    if(rows[i].length>65536||count>=100000){limited=true;break;}
    const parts=parse(rows[i]);
    if(!parts||(count+=parts.length)>100000){limited=true;break;}
    for(const [j,raw] of parts.entries()){
      const num=raw.replace(/^−/,'-');
      const numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(num)&&Number.isFinite(+num);
      const key=columnName(j);
      const col=cols[j]??={sheet:'',label:key+(!i&&!numeric&&raw?' · '+raw.slice(0,100):''),cells:[],last:-1,run:0,max:0};
      if(!numeric)continue;
      if(col.last!==i-1){
        if(col.cells.length)col.cells.push(null);
        col.run=0;
      }
      col.last=i;col.max=Math.max(col.max,++col.run);
      col.cells.push({at:key+(i+1),value:+num});
    }
  }
  return {columns:cols.filter(c=>c.max>=12).map(({sheet,label,cells})=>({sheet,label,cells})),limited};
}
