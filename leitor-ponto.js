/* Leitor do cartão de ponto: acha a grade pela cor, endireita e lê as batidas. Sem internet. */
(function(raiz){
const VX=[0,.0826,.2265,.3695,.514,.6575,.8015,.9195,1]; // colunas: Dia, 3x (ENT, SAI), Total
function cores(d,n){const la=new Uint8Array(n),az=new Uint8Array(n);
  for(let i=0,j=0;i<n;i++,j+=4){const r=d[j],g=d[j+1],b=d[j+2],M=Math.max(r,g,b),m=Math.min(r,g,b),c=M-m;if(M<70||c<45)continue;
    if(r===M&&g>b&&c/M>.33){const h=60*(g-b)/c;if(h>5&&h<34)la[i]=1}
    else if(b===M&&g>=r&&c/M>.33){const h=240-60*(g-r)/c;if(h>190&&h<228)az[i]=1}}
  return{la,az}}
function integral(m,W,H){const S=new(m instanceof Float32Array?Float64Array:Int32Array)((W+1)*(H+1));for(let y=0;y<H;y++){let s=0;for(let x=0;x<W;x++){s+=m[y*W+x];S[(y+1)*(W+1)+x+1]=S[y*(W+1)+x+1]+s}}
  return(x0,y0,x1,y1)=>{x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(W,x1);y1=Math.min(H,y1);if(x1<=x0||y1<=y0)return 0;return S[y1*(W+1)+x1]-S[y0*(W+1)+x1]-S[y1*(W+1)+x0]+S[y0*(W+1)+x0]}}
// faixas cheias de cor (cabeçalho e "Quinzena")
function faixas(m,W,H){const I=integral(m,W,H),r=Math.max(3,Math.round(Math.min(W,H)*.007)),st=2,w=Math.floor(W/st),h=Math.floor(H/st),s=new Uint8Array(w*h);
  const A=(2*r+1)**2;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(I(x*st-r,y*st-r,x*st+r+1,y*st+r+1)>A*.72)s[y*w+x]=1;
  const L=[],pil=new Int32Array(w*h);
  for(let i=0;i<w*h;i++)if(s[i]===1){let k=0,n=0,sx=0,sy=0,xx=0,yy=0,xy=0;pil[k++]=i;s[i]=2;const P=[];
    while(k){const q=pil[--k],x=q%w,y=(q-x)/w;P.push(q);n++;sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y;
      for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const u=x+a,v=y+b;if(u>=0&&v>=0&&u<w&&v<h&&s[v*w+u]===1){s[v*w+u]=2;pil[k++]=v*w+u}}}
    if(n<150)continue;const mx=sx/n,my=sy/n,a=xx/n-mx*mx,b=xy/n-mx*my,c=yy/n-my*my,t=.5*Math.atan2(2*b,a-c),ct=Math.cos(t),sn=Math.sin(t);
    let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(const q of P){const x=q%w-mx,y=(q-q%w)/w-my,u=x*ct+y*sn,v=-x*sn+y*ct;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)}
    L.push({x:mx*st,y:my*st,t,u0:u0*st-r,u1:u1*st+r,v0:v0*st-r,v1:v1*st+r,n,len:(u1-u0)*st+2*r,alt:(v1-v0)*st+2*r})}
  return L}
function homog(p){ // quadrado unitário -> 4 cantos (se,sd,id,ie)
  const[[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=p,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,D=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/D,h=(dx1*dy3-dx3*dy1)/D;
  const a=x1-x0+g*x1,b=x3-x0+h*x3,c=x0,d=y1-y0+g*y1,e=y3-y0+h*y3,f=y0;return(u,v)=>{const w=g*u+h*v+1;return[(a*u+b*v+c)/w,(d*u+e*v+f)/w]}}
function modelo(rows){const cab=1.5,T=rows+cab;return{H:[0,...Array.from({length:rows+1},(_,i)=>(cab+i)/T)],V:VX,linha:i=>[(cab+i)/T,(cab+i+1)/T]}}
function linhas(d,W,H,cor){const n=W*H,s=new Float32Array(n),o=new Float32Array(n),a=cor==='laranja'?0:2,b=2-a;
  for(let i=0,j=0;i<n;i++,j+=4)s[i]=(d[j+a]-d[j+b])/(d[j]+d[j+1]+d[j+2]+30);
  const I=integral(s,W,H),r=Math.round(W*.013),A=(2*r+1)**2;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=s[y*W+x]-I(x-r,y-r,x+r+1,y+r+1)/A;o[y*W+x]=v>0?Math.min(.12,v)/.12:0}return o}
// fração dos pontos em que a linha é mais colorida que os dois lados
function qualidade(m,W,H,q,rows){const M=modelo(rows),h=homog(q),v=(a,b)=>{const[x,y]=h(a,b),X=Math.round(x),Y=Math.round(y);let s=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++)if(X+i>=0&&Y+j>=0&&X+i<W&&Y+j<H)s+=m[(Y+j)*W+X+i];return s};
  let k=0,n=0;const dv=.35/(rows+1.5);for(let j=1;j<M.H.length;j++)for(let i=0;i<24;i++){const u=.02+.96*(i+.5)/24,c=v(u,M.H[j]);n++;if(c>v(u,M.H[j]-dv)&&c>v(u,M.H[j]+dv)*1.2&&c>.05)k++}
  for(let j=1;j<8;j++)for(let i=0;i<30;i++){const w=(i+.5)/30,c=v(M.V[j],w);n++;if(c>v(M.V[j]-.03,w)*1.2&&c>v(M.V[j]+.03,w)*1.2&&c>.05)k++}return k/n}
function ajusta(m,W,H,p,rows){
  const M=modelo(rows);let atual=p;
  for(const raio of[Math.round(W*.012),Math.round(W*.006),Math.round(W*.003)]){
    // máscara borrada (caixa) = tolerância
    const I=integral(m,W,H),r=Math.max(1,raio>>1),A=(2*r+1)**2,val=(x,y)=>{x=Math.round(x);y=Math.round(y);return I(x-r,y-r,x+r+1,y+r+1)/A};
    const nota=q=>{const h=homog(q);let s=0,n=0;for(const v of M.H)for(let i=0;i<=30;i++){const[a,b]=h(i/30,v);s+=Math.min(.5,val(a,b));n++}
      for(const u of M.V)for(let i=0;i<=40;i++){const[a,b]=h(u,i/40);s+=Math.min(.5,val(a,b));n++}return s/n};
    let best=nota(atual),passo=raio*1.5;
    while(passo>.4){let mel=false;for(let k=0;k<4;k++)for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const q=atual.map(z=>[...z]);q[k][0]+=a*passo;q[k][1]+=b*passo;const s=nota(q);if(s>best+1e-5){best=s;atual=q;mel=true}}
      for(const[ks,a,b]of[[[2,3],0,1],[[2,3],0,-1],[[2,3],1,0],[[2,3],-1,0],[[1,2],1,0],[[1,2],-1,0],[[0,3],1,0],[[0,3],-1,0],[[0,1],0,1],[[0,1],0,-1],[[0,1,2,3],0,1],[[0,1,2,3],0,-1],[[0,1,2,3],1,0],[[0,1,2,3],-1,0]]){const q=atual.map(z=>[...z]);for(const k of ks){q[k][0]+=a*passo;q[k][1]+=b*passo}const s=nota(q);if(s>best+1e-5){best=s;atual=q;mel=true}}
      if(!mel)passo/=2}
    atual.nota=best}
  return atual}
function acha(d,W,H){
  const C=cores(d,W*H);let best=null;
  for(const[cor,m,rows,k]of[['laranja',C.la,16,2.09],['azul',C.az,15,1.83]]){
    const F=faixas(m,W,H).filter(f=>f.len/f.alt>5&&Math.abs(f.t)<.6&&f.len>W*.25);if(!F.length)continue;
    const P=[],pt=(f,u,v)=>{const c=Math.cos(f.t),s=Math.sin(f.t);return[f.x+u*c-v*s,f.y+u*s+v*c]};
    for(const q of F)for(const c of F){const vx=q.x-c.x,vy=q.y-c.y,L=q.len;if(vy<L*.4||vy>L*.9||Math.abs(q.len/c.len-1)>.2)continue;
      const e=pt(q,q.u0,q.v1),r=pt(q,q.u1,q.v1),lc=q.len+(q.len-c.len)*k,t=q.t+(q.t-c.t)*k,mx=(e[0]+r[0])/2+vx*k,my=(e[1]+r[1])/2+vy*k,cx=Math.cos(t)*lc/2,cy=Math.sin(t)*lc/2;
      P.push([e,r,[mx+cx,my+cy],[mx-cx,my-cy]]);
      const cx2=Math.cos(q.t)*q.len/2,cy2=Math.sin(q.t)*q.len/2;P.push([e,r,[mx+cx2,my+cy2],[mx-cx2,my-cy2]])}
    if(!P.length)for(const f of F)for(const z of[1.22,1.28,1.34])P.push([pt(f,f.u0,f.v1),pt(f,f.u1,f.v1),pt(f,f.u1,f.v1+f.len*z),pt(f,f.u0,f.v1+f.len*z)]);
    const l=linhas(d,W,H,cor);
    for(const p of P){const q=ajusta(l,W,H,p,rows),ql=qualidade(l,W,H,q,rows);q.ql=ql;if(!best||ql>best.q.ql)best={cor,lado:rows===16?2:1,rows,q}}}
  return best}
const CW=200,RH=100; // célula endireitada
function endireita(d,W,H,g,canal){ // tinta 0..255 por linha da tabela
  const h=homog(g.q),M=modelo(g.rows),L=Math.round(CW/.1437),A=RH*(g.rows+1.5),o=new Float32Array(L*A);
  for(let y=0;y<A;y++)for(let x=0;x<L;x++){const[a,b]=h((x+.5)/L,(y+.5)/A);if(a<0||b<0||a>=W-1||b>=H-1){o[y*L+x]=255;continue}const X=a|0,Y=b|0,fx=a-X,fy=b-Y,v=(i,j)=>d[((Y+j)*W+X+i)*4+canal];o[y*L+x]=(v(0,0)*(1-fx)+v(1,0)*fx)*(1-fy)+(v(0,1)*(1-fx)+v(1,1)*fx)*fy}
  // fundo local: percentil alto em blocos
  const B=50,bw=Math.ceil(L/B),bh=Math.ceil(A/B),bg=new Float32Array(bw*bh);
  for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const v=[];for(let y=j*B;y<Math.min(A,j*B+B);y+=2)for(let x=i*B;x<Math.min(L,i*B+B);x+=2)v.push(o[y*L+x]);v.sort((a,b)=>a-b);bg[j*bw+i]=v[(v.length*.8)|0]}
  const t=new Float32Array(L*A);for(let y=0;y<A;y++)for(let x=0;x<L;x++){const gx=Math.min(bw-1.001,Math.max(0,x/B-.5)),gy=Math.min(bh-1.001,Math.max(0,y/B-.5)),i=gx|0,j=gy|0,a=gx-i,b=gy-j,f=(bg[j*bw+i]*(1-a)+bg[j*bw+i+1]*a)*(1-b)+(bg[(j+1)*bw+i]*(1-a)+bg[(j+1)*bw+i+1]*a)*b;t[y*L+x]=Math.max(0,1-o[y*L+x]/Math.max(f,40))}
  return{t,L,A,M}}

/* fonte de pontos 5x7 do relógio */
const G={0:'01110100011000110001100011000101110',1:'00100011000010000100001000010001110',2:'01110100010000100010001000100011111',3:'01110100010000100110000011000101110',4:'00010001100101010010111110001000010',5:'11111100001111000001000011000101110',6:'00110010001000011110100011000101110',7:'11111000010001000100010000100001000',8:'01110100011000101110100011000101110',9:'01110100011000101111000010001001100'};
// fonte das horas, 4x9, tirada das batidas reais; 2 e 4 têm mais de um desenho possível
const F9={0:['.XX.X..XX..XX..XX..XX..XX..XX..X.XX.'],1:['..X..XX.X.X...X...X...X...X...X.XXXX'],
2:['.XX.X..X...X...X..X..X..X...X...XXXX','.XX.X..X...X...X..X..X...X..X...XXXX'],3:['.XX.X..X...X...X.XX....X...XX..X.XX.'],
4:['..X..XX..XX.X.X.X.X.XXXX..X...X...X.','...X..XX..XX.X.XX..XX..XXXXX...X...X'],5:['XXXXX...X...X...XXX....X...XX..X.XX.'],6:['..XX.X..X...XXX.X..XX..XX..XX..X.XX.'],
7:['XXXX...X...X...X..X...X..X...X...X..'],8:['.XX.X..XX..XX..X.XX.X..XX..XX..X.XX.'],9:['.XX.X..XX..XX..XX..X.XXX...X..X.XX..']};
function pts9(k){const o=[];for(let i=0;i<36;i++)if(k[i]==='X')o.push([4+1.6+4.95*(i%4),4+3.4+6.74*(i>>2)]);return o}
const DW=18,DH=60,PX=[0,26,0,69,95],CX=48; // posição dos dígitos e dos dois-pontos
function borra(f,w,h,pts,sx,sy){for(const[x,y]of pts)for(let j=0;j<h;j++)for(let i=0;i<w;i++){const v=Math.exp(-((i+.5-x)**2)/(2*sx*sx)-((j+.5-y)**2)/(2*sy*sy));if(v>f[j*w+i])f[j*w+i]=v}return f}
function pontos(g,x,y,w,h){const o=[];for(let r=0;r<7;r++)for(let c=0;c<5;c++)if(G[g][r*5+c]==='1')o.push([x+(c+.5)/5*w,y+(r+.5)/7*h]);return o}
function normal(f){let m=0;for(const v of f)m+=v;m/=f.length;let s=0;for(let i=0;i<f.length;i++){f[i]-=m;s+=f[i]*f[i]}s=Math.sqrt(s)||1;for(let i=0;i<f.length;i++)f[i]/=s;return f}
const mold={};
function moldes(e){if(mold[e])return mold[e];const w=Math.round((DW+8)*e),h=Math.round((DH+8)*e),o={w,h,d:[],dia:[]};
  for(let g=0;g<10;g++)o.d.push(F9[g].map(k=>normal(borra(new Float32Array(w*h),w,h,pts9(k).map(p=>p.map(v=>v*e)),2.5*e,3.4*e))));
  o.dp=normal(borra(new Float32Array(w*h),w,h,[[13*e,(4+22)*e],[13*e,(4+46)*e]],3.4*e,4.6*e));
  // dia girado: lê de baixo para cima
  o.dw=Math.round(46*e);o.dh=h;for(let n=0;n<32;n++){const P=[];[Math.floor(n/10),n%10].forEach((g,k)=>{for(const[x,y]of pontos(g,0,0,27,38))P.push([(4+y)*e,(4+60-(k*33+x))*e])});o.dia.push(normal(borra(new Float32Array(o.dw*o.dh),o.dw,o.dh,P,2.6*e,2.4*e)))}
  return mold[e]=o}
function ncc(T,L,A,x,y,m,w,h){let s=0,q=0,c=0;if(x<0||y<0||x+w>L||y+h>A)return 0;for(let j=0;j<h;j++){const b=(y+j)*L+x,a=j*w;for(let i=0;i<w;i++){const v=T[b+i];s+=v;q+=v*v;c+=v*m[a+i]}}const n=w*h,z=q-s*s/n;return z<n*2e-4?0:c/Math.sqrt(z)}
function metade(E){const L=E.L>>1,A=E.A>>1,t=new Float32Array(L*A);for(let y=0;y<A;y++)for(let x=0;x<L;x++){const k=2*y*E.L+2*x;t[y*L+x]=(E.t[k]+E.t[k+1]+E.t[k+E.L]+E.t[k+E.L+1])/4}return{t,L,A}}
function hora(E,x,y,e,M){ // melhor HH:MM com o canto em x,y
  const N=PX.map((p,i)=>i===2?null:M.d.map(v=>Math.max(...v.map(m=>ncc(E.t,E.L,E.A,Math.round(x+(p-4)*e),Math.round(y-4*e),m,M.w,M.h)))));
  const dp=ncc(E.t,E.L,E.A,Math.round(x+(CX-4)*e),Math.round(y-4*e),M.dp,M.w,M.h);
  return escolhe(N,dp)}
function escolhe(N,dp){
  const top=(a,ok)=>{let b=-1,s=-1,v=-9,u=-9;a.forEach((n,g)=>{if(!ok(g))return;if(n>v){u=v;s=b;v=n;b=g}else if(n>u){u=n;s=g}});return{g:b,v,m:v-u,s}};
  const a=top(N[0],g=>g<3),b=top(N[1],g=>a.g<2||g<4),c=top(N[3],g=>g<6),d=top(N[4],()=>true);
  return{seg:[a,b,c,d].map(z=>z.g+'>'+z.s+' '+z.m.toFixed(2)),txt:''+a.g+b.g+':'+c.g+d.g,v:(a.v+b.v+c.v+d.v+dp)/5,min:Math.min(a.v,b.v,c.v,d.v),marg:Math.min(a.m,b.m,c.m,d.m),dp}}
function batida(E,E2,xa,xb,ya,yb){ // procura uma batida que comece em xa..xb
  let b={v:-9};const M2=moldes(.5);
  for(let y=ya;y<=yb;y+=4)for(let x=xa;x<=xb;x+=4){const dp=ncc(E2.t,E2.L,E2.A,Math.round(x/2+(CX-4)/2),Math.round(y/2-2),M2.dp,M2.w,M2.h);if(dp<.3)continue;const r=hora(E2,x/2,y/2,.5,M2);if(r.v>b.v)b={...r,x,y}}
  if(b.v<.35)return null;
  let f={v:-9};for(const e of[.94,1,1.06]){const M=moldes(e);for(let y=b.y-5;y<=b.y+5;y+=1.5)for(let x=b.x-5;x<=b.x+5;x+=1.5){const r=hora(E,x,y,e,M);if(r.v>f.v)f={...r,x,y,e}}}
  const M=moldes(f.e);
  // cada dígito se acomoda sozinho alguns pixels
  {const N=PX.map((p,i)=>i===2?null:M.d.map(v=>{let b=-1;for(const m of v)for(let dy=-3;dy<=3;dy+=1.5)for(let dx=-3;dx<=3;dx+=1.5)b=Math.max(b,ncc(E.t,E.L,E.A,Math.round(f.x+(p-4)*f.e+dx),Math.round(f.y-4*f.e+dy),m,M.w,M.h));return b}));Object.assign(f,escolhe(N,f.dp))}
  f.dias=M.dia.map(()=>-1);for(let dy=-5;dy<=5;dy+=2.5)for(let dx=-6;dx<=6;dx+=2)M.dia.forEach((m,n)=>{const s=ncc(E.t,E.L,E.A,Math.round(f.x+(-49+dx)*f.e),Math.round(f.y+(-4+dy)*f.e),m,M.dw,M.dh);if(s>f.dias[n])f.dias[n]=s});
  return f}
function tabela(d,W,H,g){
  const E=endireita(d,W,H,g,g.lado===2?0:2),E2=metade(E),{L,A,t}=E,out=[];
  const IT=(x0,x1,y0,y1)=>{let s=0;for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2)if(t[y*L+x]>.28)s++;return s*4/((x1-x0)*(y1-y0))};
  for(let r=0;r<g.rows;r++){const y0=Math.round((1.5+r)*RH),dia=(g.lado===2?16:1)+r,cel=[],l={dia,cel,mao:false};let mao=0;
    for(let c=0;c<6;c++){const a=Math.round(VX[c+1]*L),b=Math.round(VX[c+2]*L),k=IT(a+12,b-12,y0+14,y0+RH-14);
      if(k<.035)continue;const u=batida(E,E2,a+14,a+84,y0+2,y0+44);
      if(u&&u.v>.5&&u.min>.35){let bd=dia;for(const n of[dia-2,dia-1,dia+1,dia+2])if(n>0&&n<32&&u.dias[n]>u.dias[bd])bd=n;cel.push({c,seg:u.seg,hora:u.txt,v:u.v,min:u.min,marg:u.marg,diaLido:bd,diaDif:u.dias[bd]-u.dias[dia],certa:u.v>.6&&u.min>.5&&u.marg>.05&&u.dias[bd]-u.dias[dia]<.1})}
      else if(k>.05){mao++;cel.push({c,ilegivel:true,tinta:k})}}
    if(mao>=2)l.mao=true;out.push(l)}
  return out}
// etiqueta endireitada (cinza), logo acima da faixa "Quinzena"
function etiqueta(d,W,H,g){const h=homog(g.q),w=1400,a=1000,o=new Uint8ClampedArray(w*a*4);for(let y=0;y<a;y++)for(let x=0;x<w;x++){const[X,Y]=h(x/w,-.62+.6076*y/a),i=Math.max(0,Math.min(W-2,X|0)),j=Math.max(0,Math.min(H-2,Y|0)),u=Math.min(1,Math.max(0,X-i)),v=Math.min(1,Math.max(0,Y-j)),p=(j*W+i)*4,q=p+W*4;const l=k=>d[k]*.3+d[k+1]*.59+d[k+2]*.11,z=(l(p)*(1-u)+l(p+4)*u)*(1-v)+(l(q)*(1-u)+l(q+4)*u)*v,n=(y*w+x)*4;o[n]=o[n+1]=o[n+2]=z;o[n+3]=255}return{w,h:a,px:o}}
raiz.PrumoPonto={etiqueta,tabela,cores,faixas,acha,ajusta,homog,modelo,endireita,VX,CW,RH};
})(typeof globalThis!=='undefined'?globalThis:self);
