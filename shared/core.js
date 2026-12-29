// Google YAMNet classification-tflite/1, Apache-2.0. Independent CPU implementation.
// Inputs are mono PCM in [-1,1]. No remote inference or hidden fallback predictions.
function makeEngine(P,decode) {
  const layers=P.l.map(([s,b,q,h])=>[decode(s),b,q,h]);
  function spectrum(x) {
    const a=new Float64Array(512), b=new Float64Array(512);
    for(let j=0;j<400;j++) a[j]=x[j]*P.h[j];
    for(let i=1,j=0;i<512;i++){
      let k=256;while(j&k){j^=k;k>>=1} j^=k;
      if(i<j){let v=a[i];a[i]=a[j];a[j]=v}
    }
    for(let n=2;n<=512;n*=2) for(let j=0;j<n/2;j++){
      const u=Math.cos(2*Math.PI*j/n),v=-Math.sin(2*Math.PI*j/n);
      for(let i=j;i<512;i+=n){
        const k=i+n/2,r=a[k]*u-b[k]*v,s=a[k]*v+b[k]*u;
        a[k]=a[i]-r;b[k]=b[i]-s;a[i]+=r;b[i]+=s;
      }
    }
    for(let i=0;i<257;i++) a[i]=Math.sqrt(a[i]**2+b[i]**2);
    return a
  }
  const clamp=x=>Math.max(0,Math.min(255,Math.round(x)));
  function forward(x){
    let X=new Int16Array(96*64);
    for(let j=0;j<96;j++){
      const f=spectrum(x.subarray(160*j));
      for(let i=0;i<64;i++){
        let r=P.z; for(const [k,w] of P.mel[i]) r+=w*f[k];
        X[64*j+i]=Math.max(-144,Math.min(111,Math.round(Math.log(r)/P.q)));
      }
    }
    let H=96,W=64,C=1;
    for(let l=0;l<27;l++){
      const [a,b,q,[,h,w,c]]=layers[l], step=H/h,pad=step===1?1:0;
      const Y=new Uint8Array(h*w*c);
      if(l>0 && !(l%2)){
        for(let j=0;j<h*w;j++) for(let o=0;o<c;o++){
          let v=b[o],m=o*C,k=j*C;
          for(let i=0;i<C;i++)v+=a[m+i]*X[k+i];
          Y[j*c+o]=clamp(v*q[o])
        }
      }else{
        for(let j=0;j<h;j++)for(let i=0;i<w;i++)for(let o=0;o<c;o++){
          let v=b[o];
          for(let u=0;u<3;u++)for(let t=0;t<3;t++){
            const y=j*step+u-pad,z=i*step+t-pad;
            if(y>=0&&y<H&&z>=0&&z<W)v+=a[l?(u*3+t)*c+o:o*9+u*3+t]*X[(y*W+z)*C+(l?o:0)];
          }
          Y[(j*w+i)*c+o]=clamp(v*q[o])
        }
      }
      X=Y;H=h;W=w;C=c
    }
    const e=new Uint8Array(C);
    for(let i=0;i<C;i++){let v=0;for(let j=0;j<H*W;j++)v+=X[j*C+i];e[i]=clamp(v*P.pool/(H*W))}
    const [a,b,q]=layers[27],p=b.map((v,j)=>{
      for(let i=0;i<C;i++)v+=e[i]*a[j*C+i];
      return clamp(256/(1+Math.exp(-Math.round(v*q[0])*P.out)))/256
    });
    return {v:p[0],score:Math.max(p[1],p[2]),e:Array.from(e)}
  }
  return function run(input,sr){
    if(!input.length||!sr)throw Error('音频为空');
    const n=15600,N=Math.round(input.length*16000/sr),x=new Float32Array(Math.max(n,N));
    const power=new Float64Array(x.length+1);
    for(let j=0;j<N;j++){
      const t=j*sr/16000,i=Math.floor(t),a=input[i]||0;
      x[j]=a+((input[i+1]??a)-a)*(t-i);power[j+1]=power[j]+x[j]*x[j]
    }
    let start=0,best=-1;
    for(let i=0;;i=Math.min(i+160,x.length-n)){
      const en=power[i+n]-power[i];if(en>best){best=en;start=i}
      if(i===x.length-n)break;
    }
    const rms=Math.sqrt(best/n),meta={rms,start:start/16000,seconds:N/16000};
    if(rms<.002)return {...meta,status:'silent',score:0,v:0};
    const r=forward(x.subarray(start,start+n));
    return {...meta,...r,status:r.score>=.15&&r.score>r.v?'cat':r.v>=.15?'speech':'unknown'}
  }
}
function unit(v){let n=Math.sqrt(v.reduce((s,x)=>s+x*x,0))||1;return v.map(x=>x/n)}
function dot(a,b){let s=0;for(let j=0;j<a.length;j++)s+=a[j]*b[j];return s}
function context(r,rows,head){
  if(r.status!=='cat')return null;
  const v=unit(r.e);
  const nearest=rows.filter(t=>t.label&&t.label!=='非猫声'&&t.r.status==='cat').map(t=>({label:t.label,s:dot(v,unit(t.r.e))})).sort((a,b)=>b.s-a.s).slice(0,3);
  if(nearest.length===3&&nearest[1].s>=.65){
    const similar=nearest.filter(t=>t.s>=.65),same=similar.filter(t=>t.label===similar[0].label);
    if(same.length>=2)return {name:same[0].label,n:same.length,total:similar.length,similarity:same[0].s}
  }
  if(!head)return {name:null,count:nearest.length};
  const p=head.W.map((a,i)=>Math.exp(head.b[i]+dot(v,a))),max=Math.max(...p),score=max/p.reduce((a,b)=>a+b);
  return {name:score>=.50?['梳毛','等食','陌生处独处'][p.indexOf(max)]:null,score}
}
if(typeof module!=='undefined')module.exports={makeEngine,context};
