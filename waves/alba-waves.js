/*!
ALBA Waves 1.0.0 · WebGL 2 · original breaker from ALBA Carve
MIT License

Copyright (c) 2026 hjlhjl0128-maker

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

(function(root) {
'use strict';

// ── Wave packet centre, in world metres ──
function ridgeAt(z,t,id=1){
 function packet(channel){
  let a=(Math.imul(id,1597334677)+Math.imul(channel,3812015801)+743)>>>0
  a=Math.imul(a^(a>>>16),2246822519);a=Math.imul(a^(a>>>13),3266489917)
  return ((a^(a>>>16))>>>8)/16777216
 }
 const phase=2*Math.PI*packet(1)
 return 92-6.25*t+78.125*id+(.022+.037*packet(2))*84*Math.sin(z/84)+1.86*Math.sin(.035*z+.275*t+phase)+.36*Math.sin(.109*z-.32*t+phase*1.6)+.096*Math.sin(.239*z-.58*t)+.042*Math.sin(.52*z+1.1*t)
}

// ── Public entry point ──
/**
 * Create an ocean in a dedicated WebGL2 canvas. No listeners, DOM queries,
 * downloads or animation loop. Your application's clock owns every frame.
 */
function create(canvas, options={}) {
 if (!canvas || typeof canvas.getContext !== 'function') throw new TypeError('Expected a canvas')
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:false})
 if (!gl) throw new Error('ALBA Waves requires WebGL 2 with hardware acceleration')
 const quality=options.quality??'high'
 if(!['high','low'].includes(quality))throw new RangeError('quality must be high or low')
 const low=quality==='low'
 const release=[]
 function own(object,remove){
  if(!object) throw new Error('Unable to allocate a WebGL resource')
  release.push(()=>remove.call(gl,object))
  return object
 }
 let disposed=false
 function check(){
  if(disposed)throw new Error('Ocean is disposed')
  if(gl.isContextLost())throw new Error('WebGL context lost; recreate the ocean after restoration')
 }
 function dispose(){
  if(disposed)return
  disposed=true
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.useProgram(null)
  gl.bindVertexArray(null)
  for(const free of release.reverse())free()
  release.length=0
 }
 function finite(x,name){
  if(!Number.isFinite(x))throw new TypeError(name+' must be finite')
  return x
 }
 function resize(width,height,pixelRatio=1) {
  check()
  if(!(finite(width,'width')>0&&finite(height,'height')>0&&finite(pixelRatio,'pixelRatio')>0))
    throw new RangeError('Canvas dimensions and pixel ratio must be positive')
  const w=Math.max(1,Math.round(width*pixelRatio)), h=Math.max(1,Math.round(height*pixelRatio))
  if(canvas.width!==w)canvas.width=w
  if(canvas.height!==h)canvas.height=h
  gl.viewport(0,0,w,h)
 }

// ── Math, seeded fields and shader compilation ──
const PI=Math.PI,TAU=PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const sum=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,k)=>a.map(v=>v*k);
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function normalize(a){return scale(a,1/Math.sqrt(dot(a,a)))}
function perspective(fov,aspect,near,far){
 const k=1/Math.tan(.5*fov),r=1/(near-far);
 return [k/aspect,0,0,0,0,k,0,0,0,0,(far+near)*r,-1,0,0,2*near*far*r,0];
}
function lookAt(p,d,axis=[0,1,0]){
 const z=normalize(sub(p,d)),x=normalize(cross(axis,z)),y=cross(z,x);
 return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,p),-dot(y,p),-dot(z,p),1];
}
function times(a,b){
 let m=new Float32Array(16);
 for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)m[i+j*4]+=a[i+k*4]*b[k+4*j];
 return m;
}
let seed=743;
function random(){return (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296}
function smooth(x){return x*x*(3-2*x)}
// Tileable fractal height, two slopes, and a fine-scale random field.
function noiseTexture(){
 const n=512,h=new Float32Array(n*n),rgba=new Uint8Array(n*n*4);
 for(let m=8,amp=.53;m<=256;m*=2,amp*=.57){
  const cells=Float32Array.from({length:m*m},()=>random()-.5);
  for(let y=0;y<n;y++){
   const t=y*m/n,r=Math.floor(t),j=r*m,j2=(r+1)%m*m,b=smooth(t-r);
   for(let x=0;x<n;x++){
    const u=x*m/n,i=Math.floor(u),i2=(i+1)%m,a=smooth(u-i);
    h[y*n+x]+=amp*lerp(lerp(cells[j+i],cells[j+i2],a),lerp(cells[j2+i],cells[j2+i2],a),b);
   }
  }
 }
 for(let i=0;i<n*n;i++){
  const x=i%n,r=i-x;
  rgba[4*i]=clamp(128+305*h[i],0,255);
  rgba[4*i+1]=clamp(128+4100*(h[r+(x+1)%n]-h[r+(x+n-1)%n]),0,255);
  rgba[4*i+2]=clamp(128+4100*(h[(i+n)%h.length]-h[(i+h.length-n)%h.length]),0,255);
  rgba[4*i+3]=random()*255;
 }
 gl.bindTexture(gl.TEXTURE_2D,own(gl.createTexture(),gl.deleteTexture));
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
}
noiseTexture();
const header=`#version 300 es
precision highp float;
precision highp sampler2D;
uniform mat4 VP;
uniform vec3 eye,forward,right,up;
uniform float clock,aspect,lens;
const float endless=1.,daylight=1.,freeLook=1.,tracking=0.,lowLight=0.,deepSea=0.,blueWater=0.;
uniform sampler2D field;
const float dusk=0.;
#define sun normalize(mix(mix(mix(vec3(.55,.53,-.83),vec3(-.433,.109,.9014),endless),vec3(.409,.238-.081*blueWater,-.91),deepSea),vec3(.019,.153,-1.),dusk))
float sat(float x){return clamp(x,0.,1.);}
float n(vec2 p){return textureLod(field,p,0.).r;}
float f(vec2 p){return texture(field,p).r;}
// Shared low-sun radiance for the atmosphere, wave reflections and haze.
vec3 evening(vec3 d){
 float h=max(0.,d.y);
 float mu=max(0.,dot(d,sun));
 float beam=mu*mu;
 vec3 horizon=mix(vec3(.925,.569,.466),vec3(1.19,.715,.318),beam);
 vec3 mid=mix(vec3(.753,.392,.427),vec3(.986,.468,.246),beam);
 vec3 rose=mix(vec3(.493,.362,.507),vec3(.736,.394,.419),beam);
 vec3 c=mix(horizon,mid,smoothstep(.01,.155,h));
 c=mix(c,rose,smoothstep(.08,.326,h));
 c=mix(c,vec3(.215,.225,.388),smoothstep(.202,.596,h));
 c=mix(c,vec3(.055,.10,.227),smoothstep(.51,.98,h));
 float r2=max(0.,2.-2.*mu);
 return c+vec3(.46,.313,.078)*exp(-r2*9.)
         +vec3(.82,.503,.181)*exp(-r2*132.);
}
vec3 sky(vec3 d){
 if(dusk>.5)return evening(d);
 float g=pow(sat(d.y),.61);
 vec3 col=mix(mix(vec3(.904,.945,.959),vec3(.968,.99,.97),tracking),mix(vec3(.235,.413,.591),vec3(.61,.747,.827),tracking),g*1.13);
 float mu=max(dot(d,sun),0.);
 col+=vec3(.94,.89,.81)*(.145*pow(mu,8.)+.35*pow(mu,67.)+1.5*pow(mu,932.));
 vec3 warm=mix(vec3(.967,.787,.573),vec3(.135,.295,.475),pow(sat(d.y),.54)*1.38);
 warm+=vec3(1.,.712,.401)*(.175*pow(mu,8.)+.246*pow(mu,56.)+.43*pow(mu,770.));
 return mix(col,warm,deepSea);
}
vec3 fog(vec3 c,float dist,vec3 dir){
 vec3 mist=mix(vec3(.62,.782,.838),vec3(.92,.919,.898),pow(sat(dot(dir,sun)),5.));
 if(dusk>.5){
  float nearSun=pow(sat(dot(dir,sun)),7.);
  mist=mix(vec3(.592,.384,.431),vec3(1.12,.611,.273),nearSun);
 }
 return mix(c,mist,1.-exp(-dist*.0044));
}
uniform float rawLight;
vec3 film(vec3 c){
 c=max(vec3(0.),c);
 if(rawLight>.5)return c;
 c=mix(c,.74+.26*(1.-exp(-max(c-.74,0.)*4.)),step(vec3(.74),c));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
 float y=dot(c,vec3(.23,.68,.09));
 c=mix(c,vec3(y),.112);
 c=(c-.42)*1.092+.418+vec3(.012,.014,.031)*(1.-smoothstep(.0,.43,y));
 return clamp(c+(grain-.5)*mix(.017,.0038,daylight),0.,1.);
}
`;
const common=header.slice(0,header.indexOf('vec3 film'));
function program(name,vs,fs){
 const p=own(gl.createProgram(),gl.deleteProgram);
 for(const [type,source] of [[gl.VERTEX_SHADER,common+vs],[gl.FRAGMENT_SHADER,header+fs]]){
  let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(name+' 셰이더 컴파일 실패\n'+gl.getShaderInfoLog(s)+'\n'+source.split('\n').map((t,i)=>(i+1)+' '+t).join('\n'));
  gl.attachShader(p,s);gl.deleteShader(s);
 }
 if(name==='Sample')gl.transformFeedbackVaryings(p,['pos','S','material'],gl.INTERLEAVED_ATTRIBS);
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(name+' 링크 실패\n'+gl.getProgramInfoLog(p));
 const uniforms={};
 for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
  const key=gl.getActiveUniform(p,i).name;uniforms[key]=gl.getUniformLocation(p,key);
 }
 return {p,uniforms};
}
function grid(nx,ny){
 const vao=own(gl.createVertexArray(),gl.deleteVertexArray);gl.bindVertexArray(vao);
 const a=new Float32Array((nx+1)*(ny+1)*2),ix=new Uint32Array(nx*ny*6);
 let k=0,j=0;
 for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
  a[k++]=x/nx;a[k++]=y/ny;
  if(x<nx&&y<ny){
   let i=x+(nx+1)*y;
   ix[j++]=i;ix[j++]=i+1;ix[j++]=i+nx+1;
   ix[j++]=i+nx+1;ix[j++]=i+1;ix[j++]=i+nx+2;
  }
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,own(gl.createBuffer(),gl.deleteBuffer));gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);
 gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);gl.enableVertexAttribArray(0);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,own(gl.createBuffer(),gl.deleteBuffer));gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ix,gl.STATIC_DRAW);
 return {vao,count:ix.length};
}

// ── Sky ──
const atmosphere=program('대기',`
out vec2 uv;
void main(){
 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.-1.;
 gl_Position=vec4(uv,1.,1.);
}`,`
in vec2 uv;
uniform float probePass;
out vec4 color;
float daylightCloud(vec2 p){
 float a=n(p*.41);
 float b=n(p*.93+.055*a);
 float c=n(p*2.6+.032*b);
 float d=n(p*6.3+.033*c);
 return .51*a+.27*b+.15*c+.07*d;
}
// Project the cloud banks over a continuous sky dome. Look toward the
// sun within the density field to separate the lit fringe from the core.
vec3 sunsetSky(vec3 d){
 float h=max(0.,d.y);
 vec3 c=evening(d);
 float mu=sat(dot(d,sun));
 float angle=length(d-sun);
 float beam=pow(mu,6.);
 vec2 axis=d.xz/(.19+h);
 vec2 drift=vec2(-.0011,.00053)*clock;
 vec2 wisps=axis*vec2(.22,.47)+drift;
 float high=daylightCloud(wisps*.36+.044*n(wisps*.56));
 float stratus=n(wisps+high*.053);
 float veil=smoothstep(.47,.72,.63*high+.37*stratus)*smoothstep(.04,.39,h);
 c=mix(c,vec3(.985,.481,.342)+beam*vec3(.24,.12,.056),.46*veil);
 vec2 p=axis*.088+vec2(.29,.103)+drift;
 vec2 q=p+.037*vec2(n(p*2.1),n(p*3.7))+.005*n(p*12.);
 float density=daylightCloud(q);
 float grain=n(q*15.5);
 float bank=density+.089*(grain-.5)-.492-.15*h-.125*(1.-smoothstep(.038,.185,angle));
 float cover=smoothstep(-.018,.061,bank)*smoothstep(.008,.075,h);
 vec2 towards=normalize(sun.xz/(.19+sun.y)-axis+vec2(.0001));
 float blocker=daylightCloud(q+towards*.022);
 float rim=exp(-max(0.,bank)*18.);
 float light=sat(.25+.41*rim+2.9*(density-blocker)+.13*grain);
 vec3 shadow=mix(vec3(.446,.251,.302),vec3(.155,.157,.286),smoothstep(.06,.51,h));
 vec3 lit=mix(vec3(.978,.405,.236),vec3(1.34,.765,.362),beam);
 c=mix(c,mix(shadow,lit,light*light)+rim*vec3(.19,.086,.04)*beam,cover);
 float disk=1.-smoothstep(.021,.0235,angle);
 float transmission=1.-.96*cover;
 c+=transmission*(vec3(3.7,2.98,1.76)*disk+vec3(1.09,.831,.425)*exp(-angle*29.));
 return mix(vec3(.644,.409,.395)+vec3(.38,.174,.029)*beam,c,smoothstep(-.006,.039,d.y));
}
vec3 tradeSky(vec3 d,float az){
 float h=max(.0,d.y);
 vec3 c=mix(vec3(.945,.909,.828),vec3(.348,.615,.768),smoothstep(-.046,.178,h));
 c=mix(c,vec3(.104,.276,.502),1.-exp(-max(0.,h-.11)*4.6));
 vec2 p=vec2(az*.226+.19-clock*.00087,h*.405+.14);
 float haze=n(p*vec2(1.72,6.3)+.03*n(p*1.9));
 c+=.115*smoothstep(.548,.78,haze);
 for(int i=0;i<2;i++){
  float j=float(i);
  vec2 q=p*(2.33-j*1.42)+vec2(.244,.613)*j;
  q+=.03*vec2(n(q*3.2),n(q*2.08));float f0=daylightCloud(q);
  float cloud=f0-.385-.783*h-.092*j+.039*sin(14.*az+.94)+.032*cos(6.5*az);
  float gate=smoothstep(.0,.054,h)*smoothstep(-.01,.034,cloud);
  float shade=daylightCloud(q+vec2(.012,.035));
  vec3 col=mix(vec3(.41,.495,.606),vec3(1.064,1.045,.98),sat(.32+(f0-shade)*3.14+.35*(1.-smoothstep(.02,.16,cloud))));
  c=mix(c,col,gate*(.73+.20*j));
 }
 if(endless>.5&&dusk<.5){
  float beam=pow(sat(dot(d,sun)),4.);
  float haze=exp(-h*4.15);
  float white=smoothstep(.36,.91,c.r);
  vec3 shaded=mix(vec3(.55,.517,.619),vec3(1.01,.642,.376),sat(.28+.73*beam));
  vec3 cloud=mix(shaded,vec3(1.14,.838,.591),white*white*(.41+.43*beam));
  vec3 upper=mix(vec3(.103,.233,.406),vec3(.604,.615,.702),exp(-h*4.85));
  vec3 sky=mix(upper,vec3(.922,.607,.399)+beam*vec3(.17,.106,.011),haze*(.47+.53*beam));
  c=mix(sky,cloud,.84*white);
  c+=.118*beam*vec3(1.,.52,.18)*smoothstep(.14,.54,h);
  return mix(vec3(.85,.645,.54),c,smoothstep(-.02,.037,h));
 }
 return mix(vec3(.73,.843,.859),c*vec3(1.,.979,.957),smoothstep(-.012,.015,d.y));
}
vec3 afternoonLight(vec3 d){
 float rad=length(d-sun);
 float disc=1.-smoothstep(.0123,.0157,rad);
 float halo=.29*exp(-rad*39.)+.177*exp(-rad*8.6)+.062*exp(-rad*3.2);
 return vec3(1.54,.82,.34)*disc+vec3(1.,.662,.293)*halo;
}
float clouds(vec2 p){
 float broad=f(p*.44);
 return f(p+.052*broad)*.71+.29*broad;
}
void main(){
 vec3 d=normalize(forward+lens*(right*uv.x*aspect+up*uv.y));
 if(probePass>.5){
   float az=uv.x*3.14159265;
   float h=(uv.y+1.)*.78539816;
   d=vec3(sin(az)*cos(h),sin(h),-cos(az)*cos(h));
   vec3 radiance=dusk>.5?sunsetSky(d):tradeSky(d,az);
   if(dusk<.5)radiance+=endless>.5?afternoonLight(d):vec3(2.52,2.26,1.81)*pow(sat(dot(d,sun)),1231.);
   // Store scaled, linear radiance, also on RGBA8 fallback targets.
   color=vec4(radiance*radiance/36.,1.);
   return;
 }
 if(dusk>.5){color=vec4(film(sunsetSky(d)),1.);return;}
 if(daylight>.5){
  float az=atan(d.x,-d.z);
  vec3 clearSky=tradeSky(d,az);
  if(az< -2.25)clearSky=mix(clearSky,tradeSky(d,az+6.2831853),smoothstep(2.25,3.05,-az));
  if(endless>.5)clearSky+=afternoonLight(d);
  color=vec4(film(clearSky),1.);return;
 }
 vec3 c=sky(d);
 float s=sat(dot(d,sun));
 vec2 p=d.xz/(max(d.y,0.)+.105)*.235+vec2(-.002,.001)*clock;
 float h=mix(clouds(p),clouds(p*vec2(.4,.74)),.82*blueWater);
 float sh=clouds(p+.011*sun.xz);
 h+=deepSea*.11*(clouds(p*2.68+.047*h)-.5);
 float density=smoothstep(.472,.665,h)*smoothstep(.01,.12,d.y);
 vec3 shade=mix(vec3(.45,.578,.692),vec3(1.08,1.04,.965),sat(.55+(h-sh)*3.7));
 shade+=vec3(1.,.83,.59)*pow(s,11.)*(.23+.58*(1.-density));
 shade=mix(shade,shade*vec3(1.06,.98,.935),deepSea);
 c=mix(c,shade,density*(.58+.19*deepSea-.49*blueWater));c*=mix(vec3(1.),vec3(.64,.78,.86),lowLight);
 c+=vec3(1.,.918,.786)*smoothstep(.99984,.99994,s)*3.;
 if(d.y<0.){
  c=mix(c,mix(vec3(.15,.37,.474),mix(vec3(.73,.843,.859),vec3(.65,.542,.39)+vec3(.33,.229,.142)*pow(sat(dot(sun,d)),18.),deepSea),smoothstep(-.18,-.048,d.y)),1.-smoothstep(-.025,0.,d.y));
 }
 // Distant ridges catch haze across the horizon.
 if(deepSea>.5 && d.y<.155){
  float az=atan(d.x,-d.z);
  float haze=pow(sat(dot(normalize(d.xz),normalize(sun.xz))),16.);
  for(int k=0;k<4;k++){
   float j=float(k);
   vec2 r=vec2(az*.26+.183*j,.19+.214*j);
   float ridge=.48*n(r)+.27*n(r*2.2)+.14*n(r*5.4)+.077*n(r*13.1)+.033*n(r*28.7);
   if(az< -2.25){
    r.x+=6.2831853*.26;
    float other=.48*n(r)+.27*n(r*2.2)+.14*n(r*5.4)+.077*n(r*13.1)+.033*n(r*28.7);
    ridge=mix(ridge,other,smoothstep(2.25,3.05,-az));
   }
   float h=(.12-.026*j)*(.14+ridge)+.012*sin(az*9.+j)-.008;
   h*=.47+.53*blueWater;
   vec3 base=mix(vec3(.641,.519,.363),vec3(.297,.279,.219),j/3.);
   vec3 tint=base+vec3(.447,.298,.126)*haze+vec3(.088,.047,.013)*(1.-smoothstep(.0,.034,d.y));
   c=mix(c,tint,(1.-smoothstep(h-.001,h+.001,d.y))*.81*smoothstep(-.025,.002,d.y+min(eye.y*.0019,.046)));
  }
 }
 color=vec4(film(c),1.);
}`);

// ── Bathymetry ──
const coast=`
float shore(float z){
 return -1.4+1.52*sin(z*.09+.35)+.42*sin(z*.182)+
  17.*exp(-pow(abs(z+84.)*.047,2.))+(51.-20.*daylight)*exp(-pow(abs(z+197.)*.021,2.));
}
float bed(vec2 p){
 float inland=shore(p.y)-p.x;
 float sand=.106*inland+.032*max(0.,inland)+.064*sin(p.y*.69+p.x*.54)+.15*sin(p.y*.24-p.x*.37)*sat((p.x-1.)*.21);
 float rise=smoothstep(9.,29.,inland);
 float prom=smoothstep(56.,89.,-p.y);
 float base=max(0.,inland-7.);
 float foothill=pow(base,.84)*(.39+.65*prom)*(1.-.634*daylight);
 float ridge=1.-abs(2.*n(p*.006)-1.);
 float erode=n(vec2((p.x-.52*p.y)*.014,.004*p.y)+ridge*.035);
 float gullies=n(p*vec2(.035,.012)+.058*erode);
 float h=foothill*(.56+.93*ridge+.55*erode)+rise*6.*(gullies-.48);if(daylight>.5){float mound=.62+.61*n(.0028*p)+.16*ridge+.12*erode;h=mix(h,foothill*mound+.74*(gullies-.5),.76); }
 return sand+rise*max(0.,h)+smoothstep(-1.,8.,inland)*prom*(5.2+5.*n(p*.025));
}
`;

// ── Swell, pitching lip, gravity and reconnecting the sheet ──
const tidesGL=`
uniform highp sampler2D liquid,shoals,traces;
vec2 chart(vec2 p){return ((p-vec2(-11.,-90.4))/vec2(.28,.88)+.5)/vec2(208.,156.);}
float local(vec2 p){return (1.-smoothstep(35.,46.,p.x))*smoothstep(-89.,-66.,p.y)*(1.-smoothstep(39.,46.,p.y));}
vec3 swellAt(vec2 p,float when){
 vec3 s=vec3(0.);
 for(int i=0;i<9;i++){
  float j=float(i),k=.107*exp(.48*j),a=.355*exp(-.503*j);
  float theta=.68*sin(3.91*j+.75);
  vec2 dir=vec2(cos(theta),sin(theta));
  if(i==3||i==5||i==8)dir.x*=-1.;
  float arg=k*dot(p,dir)+sqrt(9.81*k)*when+1.16*j;
  s+=vec3(sin(arg),dir*k*cos(arg))*a;
 }
 return s;
}
`;
// Shared by the sheet, its wet edge and the water shed from it.
// Packet centres drift along the crest, with shorter-lived tears between them.
const lipGL=`
// Rolling whitewater. Sample the same travelling ridges for the surface,
// the spray launch points and the foam's local lighting.
vec2 bankCoords(vec2 xz,float t){
 return vec2(xz.y-.72*t,xz.x+4.86*t);
}
vec2 bankProfile(vec2 uv){
 vec2 p=uv*vec2(.063,.085);
 float mass=textureLod(field,p,3.1).r;
 float curl=textureLod(field,mat2(.82,.57,-.57,.82)*p*1.83+.101*mass,3.6).r;
 return vec2(smoothstep(.17,.84,.65*mass+.35*curl),curl);
}
float bankLife(float age,float line){
 float spread=smoothstep(.05,.93,age);
 return smoothstep(.015,.36,age)*(1.-smoothstep(1.02,3.25,age))*
   smoothstep(-.96-1.19*spread,.19,line)*(1.-smoothstep(2.4+2.2*spread,8.5+2.6*spread,line));
}
float bankLift(vec2 xz,float t,float age,float line){
 float strength=bankLife(age,line);
 if(strength<.001)return 0.;
 vec2 bank=bankProfile(bankCoords(xz,t));
 // Stretch low boils along the advancing edge instead of building peaks.
 float front=1.-smoothstep(.0,2.4,abs(line-1.48+.87*(bank.y-.5)));
 return strength*(.035+.19*bank.x+.063*(bank.y-.5)+front*(.11+.21*bank.y));
}
vec2 lipBreak(float z,float t){
 float lane=z-.84*t;
 float pack=textureLod(field,vec2(.039*lane,.048*t),2.).r;
 float fold=textureLod(field,vec2(.123*lane+.074*pack,.115*t+.34),2.).r;
 return vec2(smoothstep(.29,.72,.61*pack+.39*fold),fold-.5);
}
`;
const reefGL=lipGL+`
const float period=78.125;
vec3 shortWaves(vec2 p,float t){
 vec2 seaP=p*.017+vec2(.032,.009)*t;
 float m=n(seaP)-.5;
 float ripple=dot(p,vec2(.725,-.34))+t*2.79+2.4*m;
 float counter=dot(p,vec2(-.46,-.71))+t*2.87+1.9*m;
 return vec3(.095*sin(ripple)+.064*sin(counter)+.39*m,
   .095*vec2(.725,-.34)*cos(ripple)+.064*vec2(-.46,-.71)*cos(counter));
}
float bell(float x){return exp(-x*x);}
float packet(float id,uint channel){
 uint a=uint(int(id))*1597334677u+channel*3812015801u+743u;
 a=(a^(a>>16u))*2246822519u;
 a=(a^(a>>13u))*3266489917u;
 return float((a^(a>>16u))>>8u)/16777216.;
}
// The advancing ridge and the foam follow the same long wave.
float centreLine(float z,float t,float id) {
 float ph=6.2831853*packet(id,1u);
 return 92.-6.25*t+period*id+(.022+.037*packet(id,2u))*(endless>.5?84.*sin(z/84.):z)
       +1.86*sin(.035*z+.275*t+ph);
}
float waveline(float z,float t,float id){
 float ph=6.2831853*packet(id,1u);
 return centreLine(z,t,id)+.36*sin(.109*z-.32*t+ph*1.6)
          +.096*sin(.239*z-.58*t)+.042*sin(.52*z+1.1*t);
}
// A long, shoaling carrier feeds the overturning front. Only its
// short-wave harmonics should feel the local collapse of the lip.
float shoulderProfile(float d,float lengthM){
 float q=clamp(d/lengthM,0.,1.);
 return (1.-q)*(1.-q)*(1.+.84*q);
}
float swellBack(float x,float z,float t,float id){
 float base=92.-6.25*t+period*id;
 float ph=6.2831853*packet(id,1u);
 float ref=centreLine(z,t,id);
 float gate=smoothstep(15.,47.,ref)*(1.-smoothstep(126.,226.,ref))*(1.-smoothstep(88.,163.,-z));
 if(endless>.5){gate=1.;ref=68.+30.*sin((ref-68.)/30.);} float rise=1.-smoothstep(53.,112.,ref-6.*sin(.052*z+ph));
 float group=.94+.084*sin(.048*z+.36*t+ph)+.052*cos(.086*z-.37*t+ph);
 float a=(3.86+3.84*rise)*group*(.97+.14*packet(id,3u));
 float d=x-centreLine(z,t,id);
 return gate*a*shoulderProfile(d,43.+1.74*a)*(1.-smoothstep(47.,61.,x-base));
}
// Intersect an oblique swell with an uneven reef. Broad shoulders rise
// before the face steepens. Only patches reaching the local limit pitch.

// Separate inner and outer faces of the plunging sheet.  All horizontal
// positions are metres relative to the unbroken crest, heights are fractions.
vec2 arch(vec2 a,vec2 b,vec2 c,vec2 d,float t){
 vec2 e=mix(b,c,t);
 return mix(mix(mix(a,b,t),e,t),mix(e,mix(c,d,t),t),t);
}
// A continuously fed sheet in the travelling crest frame. The two sides
// share a trajectory. The exposed back is thicker where the flow is slower.
const float gSheet=9.81;
const float jetOrigin=-6.54;
const float jetLevel=.865;
const float troughLevel=-.113;
vec2 freeSheet(float age,float speed,float lift) {
 return vec2(jetOrigin-speed*age,age*(lift-.5*gSheet*age));
}
vec2 tubeSection(float d,float H,float age,float speed,float lift,float scallop){
 vec2 root=vec2(-4.35,.476);
 vec2 vault=vec2(jetOrigin,jetLevel);
 if(d< -17.9) return vec2(d,troughLevel);
 if(d< -5.5)return arch(vec2(-17.9,troughLevel),vec2(-13.767,troughLevel),vec2(-4.35,.031),root,(d+17.9)/12.4);
 if(d< -3.65)return arch(root,vec2(-4.35,.689),vec2(-5.18,jetLevel-.012),vault,(d+5.5)/1.85);
 if(d<0.){
  bool outer=d> -1.68;
  float fraction=outer?-d/1.68:(d+3.65)/1.97;
  float tau=age*fraction;
  vec2 sheet=freeSheet(tau,speed,lift);
  float vy=lift-gSheet*tau;
  float ratio=speed/length(vec2(speed,vy));
  float thickness=H*.135*ratio*(1.-pow(fraction,3.6));
  if(outer){
   sheet+=normalize(vec2(vy,speed))*thickness;
   sheet.x+=(2.46-H*.135*lift/length(vec2(lift,speed)))*(1.-fraction)*(1.-fraction);
  }
  sheet.x+=scallop*fraction*fraction;
  return vec2(sheet.x,jetLevel+sheet.y/H);
 }
 return arch(vec2(-4.08,1.),vec2(-1.88,.995),vec2(2.55,.928),vec2(6.,.875),min(d/6.,1.));
}
// Saved on the centre sample before the offset normal queries.
float sectionTime,sectionBow,sectionHeight;
vec2 roller(float x,float z,float C,float t,float id,out vec4 event){
 sectionTime=-2.;sectionBow=-16.35;
 float d=x-C;
 float margin=1.-smoothstep(25.,37.8,abs(x-(92.-6.25*t+period*id)));
 float reach=smoothstep(15.,47.,C)*(1.-smoothstep(126.,226.,C))*(1.-smoothstep(88.,163.,-z))*margin;
 if(endless>.5)reach=margin; float ph=packet(id,4u),ph2=packet(id,5u);
 float line=z+t*(5.5+4.*ph2);
 float ridge=n(vec2(.0041*line+ph,.004*C+ph2))-.5;
 float lobe=n(vec2(.0083*(z+t*4.)+ph2,.0063*C+ph))-.5;
 float small=n(vec2(.014*z+.011*t+ph,.012*C))-.5;
 float bank=5.2*sin(.043*z+5.5*ph)+3.3*lobe+4.7*ridge;
 float reef=endless>.5?68.+30.*sin((C-68.)/30.):C;float build=1.-smoothstep(57.+bank,108.+bank,reef);
 float pinch=1.-smoothstep(52.+bank,89.+bank,reef);
 float bar=.77*sin((.043+.021*ph)*line+6.28*ph2-1.02)+.26*sin(.11*z-.39*t+ph*11.)+1.05*ridge+.73*lobe+.27*small;
 float peak=.52+.29*sin(.049*line+6.28*ph2-1.02)+.19*smoothstep(-.87,.36,bar);
 // One continuous breaking line. Its arrival is monotone along z
 // and time, so a collapsed interval cannot open between two high peaks.
 float advance=92.-6.25*t+period*id;
 float arrival=62.35-.273*(endless>.5?59.*sin(z/59.):z)+sin(.071*z+ph*6.)+.42*sin(.133*z+7.*ph2)+2.*(ph-.5);
 float phase=.12+(endless>.5?29.*sin((arrival-advance)/29.):arrival-advance)/15.3;
 float pitch=smoothstep(-.5,.52,phase);
 float fall=smoothstep(.46+.15*daylight,1.19-.043*daylight,phase);
 float stage=fall;
 float crush=smoothstep(.70+.28*daylight,1.46-.10*daylight,phase);
 float wind=n(vec2(z*.043-t*.08,.032*C+.053*t));
 float size=1.03+.19*packet(id,3u);
 float weight=clamp(1.+.139*ridge+.087*lobe+.027*small,.91,1.09);
 float height=reach*size*weight*(6.995+.5*peak+.24*sin(.057*z+.34*t+ph*8.)+.18*wind)
             *(.52+.575*build)*(1.-.18*smoothstep(1.1,2.91,phase));
 sectionHeight=height;
 float width=clamp(1.02+.29*lobe-.17*ridge+.63*(1.-build)-.12*peak,.83,1.99);
 float edge=bell((d+1.18)/(1.72+.41*ph+.38*lobe));
 float arc=d<=0.?bell(d/(6.7*width)):shoulderProfile(d,43.+1.74*height);
 float toe=bell((d+10.65*width)/(7.25*width));
 float chop=n(vec2(z*.13+.036*t,d*.11-.21*t))-.5;
 float h=height*(arc-(.138+.091*build)*toe);
 // Advance the body under the falling lip instead of pulling the
 // horizontal displacement back when the lip hits the face.
 float spent=smoothstep(.69+.06*daylight,1.42-.245*daylight,phase);
 float lunge=reach*(.625+.12*peak+.248*pinch)*(.93+.13*ph+.077*small);
 float over=pitch*(1.-crush);
 float reachX=lunge*(1.98+(3.65+1.42*daylight)*pitch);
 float launchFactor=daylight*over;
 float wallX=-lunge*((1.98+pitch*.85)*bell((d+.48)/3.48)+2.99*pitch*edge)
             -launchFactor*reach*(2.47+.28*peak)*bell((d+1.55)/1.53);
 float boreX=-reachX*bell((d+.86)/6.43);
 float dx=mix(wallX,boreX,spent);
 float tongue=bell((d+1.66)/(1.14-.24*daylight));
 float sheetDrop=height*over*(.029*edge+(.64*fall*fall+daylight*(.068+.14*fall))*tongue*(1.-spent));
 float rolled=daylight*smoothstep(.60,1.42,phase);
 float boreY=height*(1.-.69*rolled)*(bell((d+1.9*rolled+.62)/(d<-.62?7.64:15.))-.14*toe);
 boreY+=rolled*reach*(.65+.36*chop)*bell((d+4.)/4.);
 float settling=smoothstep(.71,1.52,phase)*daylight;
 dx-=settling*(1.68+.42*chop)*reach*bell((d+5.8)/5.5);
 float wash=reach*spent*bell((d+6.5)/3.7);
 float blendDown=spent*(1.-smoothstep(0.,17.,d));
 h=mix(h,boreY,blendDown)-sheetDrop;
 h+=wash*(.48+.68*chop);
 float turbulence=(.08*arc+.34*edge+.48*fall*fall*bell((d+4.1)/5.1))*lunge*(1.-.51*spent);
 float boil=n(vec2(.105*z-t*.1,.14*(x+t*4.)))-.45;
 float rush=bell((d+7.)/3.)*(1.-.74*spent);
 h+=reach*fall*fall*rush*(.84+boil*1.47);
 dx-=reach*fall*fall*rush*(.37+.53*boil);
 h+=turbulence*(.58*chop+.49*boil+.09*sin(z*2.13+2.61*t+d*2.));
 dx+=turbulence*(wind-.5+chop*.8);
 // Small crosswinds corrugate the lip in physical space.
 vec2 flowKey=vec2(.386*z-.117*t,.149*d+.324*t);
 float fluting=n(flowKey+vec2(.18*chop,.088*boil))-.5;
 float shred=n(flowKey*2.32+vec2(.03*t,.27*t))-.5;
 float skin=reach*(.018*arc+.104*edge+.13*fall*bell((d+4.)/3.5))*(1.+.26*settling);
 h+=skin*(1.33*fluting+.69*shred);
 dx+=skin*(.81*fluting-.82*shred);
 if(d>0.){
  // Fade the local roller into the long swell, leaving d <= 0 untouched.
  float broad=swellBack(x,z,t,id);
  float spread=1.-bell(d/(10.5+.49*max(h-broad,0.)));
  h=mix(h,broad*(1.-.58*rolled*(1.-smoothstep(0.,20.,d))),mix(spread,1.,smoothstep(14.,26.,d)));
 }

 if(daylight>.5&&d> -24.&&d<12.){
  // Invert the travelling phase to recover the release time in seconds.
  float elapsed=(phase-.422)*(15.3/6.25);
  float release=t-elapsed;
  float C0=waveline(z,release,id);
  float launchBuild=1.-smoothstep(57.+5.2*sin(.043*z+5.5*ph),108.+5.2*sin(.043*z+5.5*ph),C0);
  float H0=size*(7.38+.26*sin(.057*z+.34*release+ph*8.))*(.52+.575*launchBuild);
  float speed=(.804+.039*ph+.018*sin(.122*z+ph2))*sqrt(gSheet*H0);
  float lift=.46+.21*ph;
  float H=mix(max(2.8,height/max(.01,reach)),H0,smoothstep(-.74,0.,elapsed));
  sectionHeight=reach*H;
  float hit=(lift+sqrt(lift*lift+2.*gSheet*H*(jetLevel-troughLevel)))/gSheet;
  float after=elapsed-hit;
  sectionTime=after;
  float wet=smoothstep(0.,.077,after);
  float flight=min(max(0.,elapsed),hit+.058);
  float gravity=flight/hit;
  float draw=smoothstep(.0,.53,gravity);
  stage=.5*min(gravity,1.)+.28*wet+.22*smoothstep(.077,.61,after);
  float profileWeight=smoothstep(-.51,.26,phase)
            *smoothstep(-23.9,-16.5,d)*(1.-smoothstep(.0,5.8,d));
  float ragged=.32*small+.22*chop+.109*fluting+.057*shred;
  float tipBand=bell((d+1.68)/.75);
  float feather=(1.-.63*smoothstep(.5,.94,gravity))*tipBand*(.24*fluting+.18*shred+.13*boil)*smoothstep(.18,.8,phase);
  vec2 section=tubeSection(d,H,flight,speed,lift,ragged*draw);
  // The crest is still attached before takeoff. Roll it out of the
  // upper wall continuously instead of folding zero-length triangles.
  if(d> -5.5&&d<0.){
   vec2 pre=arch(vec2(-4.35,.476),vec2(-4.35,.822),vec2(-7.52,1.03),vec2(-4.08,1.),(d+5.5)/5.5);
   section=mix(pre,section,smoothstep(-.18,.36,elapsed));
  }
  // Vary the flight of the last portion on both sides of the sheet.
  // Keep the attachment and the meeting point with the trough intact.
  if(d> -3.65&&d<0.&&gravity>0.&&gravity<1.){
    vec2 split=lipBreak(z,t);
    float fraction=d> -1.68?-d/1.68:(d+3.65)/1.97;
    float releaseWeight=smoothstep(.09,.46,gravity)*(1.-smoothstep(.89,1.,gravity));
    float lobe=(split.x-.44)*.59+split.y*.34+.17*fluting;
    float tow=releaseWeight*fraction*fraction*fraction;
    vec2 direction=normalize(vec2(-speed,lift-gSheet*flight));
    section+=tow*(direction*lobe+vec2(-direction.y,direction.x)*(.27*split.y+.12*fluting))/vec2(1.,H);
  }
  float capillary=.036*chop+.061*fluting+.032*shred;
  float perturb=(.08*boil+.04*(wind-.5)+capillary)*mix(1.,.30,smoothstep(-4.1,-2.8,d)*(1.-smoothstep(.0,1.2,d)));
  h=mix(h,reach*H*section.y+reach*(perturb+.10*gravity*ragged+feather),profileWeight);
  dx=mix(dx,reach*(section.x-d+perturb*.53+.24*feather),profileWeight);

  // A single-valued front replaces the double-valued curl in sections
  // which have struck the trough. Anchor the whitewater to the same X.
  float flooded=smoothstep(.064,.78,after);
  float settled=smoothstep(.46,2.24,after);
  float gate=smoothstep(-24.,-18.,d)*(1.-smoothstep(2.,12.,d));
  float bow=freeSheet(hit,speed,lift).x-.94*settled;
  float shove=9.03*smoothstep(-24.,-4.,d)*(1.-smoothstep(-4.,16.,d));
  // The rim continues under water. Keep its momentum until the
  // surface above it has collapsed, before relaxing the mesh spacing.
  float rimZone=bell((d+1.68)/1.95);
  // Finish unfolding before both branches reach the same elevation.
  // Otherwise opposite-facing triangles fight over the same depth.
  float regrid=smoothstep(.32,.736,after);
  float U=mix(d+dx,d-reach*shove,regrid*gate);
  float runout=speed*(1.-exp(-3.8*max(0.,after)))/3.8;
  U-=.46*reach*rimZone*runout*(1.-regrid);
  float lateral=U-bow;
  sectionBow=bow;
  // A fast, shallow surge overtakes the settling wall. Advect its
  // leading edge in the same coordinates as the foam and its spray.
  vec2 boreUV=bankCoords(vec2(C+U,z),t);
  float mass=textureLod(field,boreUV*vec2(.017,.031),3.6).r-.5;
  float churn=textureLod(field,boreUV*vec2(.061,.12)+.084*mass,3.5).r-.5;
  float front=lateral+settled*(.94+2.9*mass)+.64*churn;
  float steep=smoothstep(-.72,7.92,front);
  float collapse=height*(.328-.166*settled)*steep*(1.-.46*smoothstep(2.,19.,lateral));
  float waterLine=height*(-.099+.087*settled)*bell((front+1.)/5.2);
  float surge=smoothstep(-1.4,1.65,front)*(1.-smoothstep(1.65,6.9,front));
  float swept=waterLine+collapse+reach*surge*(.57+.31*settled+.57*mass+.41*churn);
  // Both faces drain onto a single elevation evaluated at their actual X.
  // Do not slide the vertices horizontally through a still-open cavity.
  float underside=smoothstep(-6.4,-3.7,d)*(1.-smoothstep(-2.32,-1.68,d));
  float decay=mix(flooded,smoothstep(.019,.716,after),underside);
  float spentJet=wet*(1.-smoothstep(.32,.78,after))*rimZone;
  h-=reach*spentJet*min(1.12,runout*.81);
  h=mix(h,swept,decay*gate);
  dx=U-d;
 }
 event=vec4(d,reach*(1.-smoothstep(25.,33.,abs(d))),over,stage);
 return vec2(dx,h);
}
vec2 motion(vec2 p,float t,out vec4 event){
 float id=floor((p.x-92.+6.25*t)/period+.5);
 float C=waveline(p.y,t,id);
 vec2 v=roller(p.x,p.y,C,t,id,event);
 // The back extends across the old half-wavelength cutoff. Sum the
 // preceding tail up to its zero-slope endpoint in the adjacent cell.
 if(p.x-(92.-6.25*t+period*id)<-17.)v.y+=swellBack(p.x,p.y,t,id-1.);
 return v;
}
`;

// ── Short waves, 96 directional modes ──
const windSpectrum=program('바람에 의한 잔물결',`
out vec2 patchUV;
void main(){
 patchUV=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 gl_Position=vec4(patchUV*2.-1.,0.,1.);
}`,`
in vec2 patchUV;
uniform vec4 modes[96];
uniform vec4 phases[96];
layout(location=0)out vec4 band0;
layout(location=1)out vec4 band1;
vec4 spectrum(int start){
 vec4 sum=vec4(0.);
 for(int k=0;k<48;k++){
  vec4 m=modes[start+k],a=phases[start+k];
  float q=dot(m.xy,patchUV)+m.z*clock+m.w;
  float h=sin(q);
  sum+=vec4(h*a.x,cos(q)*a.yz,h*a.w);
 }
 return .5+sum;
}
void main(){band0=spectrum(0);band1=spectrum(48);}
`);
const windFB=own(gl.createFramebuffer(),gl.deleteFramebuffer);
const windMaps=[];
function setupWind(){
 let state=871;
 function sample(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const modes=[],values=[];
 gl.bindFramebuffer(gl.FRAMEBUFFER,windFB);
 for(let band=0;band<2;band++){
  const length=band?3.65:32.;
  const used=new Set();
  for(let j=0;j<48;j++){
   let x,y,key;
   do{
    const angle=(j%5===0?1.07:-.74)+(sample()+sample()-1)*1.62;
    const k=(band?3.6:2.7)*Math.pow(band?11:9,(j+sample())/48);
    x=Math.round(k*Math.cos(angle));y=Math.round(k*Math.sin(angle));
    key=x+','+y;
   }while(used.has(key));
   used.add(key);
   const len=Math.hypot(x,y),k=TAU*len/length;
   const w=Math.sqrt(9.81*k+.000074*k*k*k);
   const steep=(band?.019:.031)*(.7+.6*sample());
   modes.push(x*TAU,y*TAU,w,TAU*sample());
   values.push(steep/k*(band?14:.76),steep*x/len,steep*y/len,steep*.86);
  }
  const tex=own(gl.createTexture(),gl.deleteTexture);windMaps.push(tex);
  gl.activeTexture(gl.TEXTURE8+band);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,9,gl.RGBA8,256,256);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+band,gl.TEXTURE_2D,tex,0);
 }
 gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('잔물결 프레임버퍼 초기화 실패');
 gl.useProgram(windSpectrum.p);
 gl.uniform4fv(windSpectrum.uniforms['modes[0]'],new Float32Array(modes));
 gl.uniform4fv(windSpectrum.uniforms['phases[0]'],new Float32Array(values));
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
}
setupWind();
let windTime=NaN;
function updateWind(t){
 if(t===windTime)return;
 windTime=t;
 gl.bindFramebuffer(gl.FRAMEBUFFER,windFB);gl.viewport(0,0,256,256);
 gl.useProgram(windSpectrum.p);gl.uniform1f(windSpectrum.uniforms.clock,t);
 gl.drawArrays(gl.TRIANGLES,0,3);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 for(let i=0;i<2;i++){
  gl.activeTexture(gl.TEXTURE8+i);gl.generateMipmap(gl.TEXTURE_2D);
 }
 gl.activeTexture(gl.TEXTURE0);gl.viewport(0,0,canvas.width,canvas.height);
}

const planeVS=`out vec2 st;
void main(){st=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(st*2.-1.,0.,1.);}`;

// ── Foam texture and phase ──
const windGL=`
uniform sampler2D windSea,ripples;
uniform highp sampler2DArray displacements,gradients;
const float fftOn=0.;
uniform sampler2D trailMap;
uniform vec2 wakeOrigin;
vec3 trailAt(vec2 p){
 vec2 uv=(p-wakeOrigin)/16.;
 return textureLod(trailMap,uv+.50390625,0.).xyz*(1.-smoothstep(.37,.49,max(abs(uv.x),abs(uv.y))))*blueWater;
}
vec2 windUV(vec2 p){
 return (p+.43*vec2(n(.012*p+.018*clock),n(.018*p-.024*clock)))/32.;
}
float energy(vec2 p){return .72+.59*n(.012*p+vec2(.021,-.013)*clock);}
vec4 windSample(vec2 p){
 vec4 a=textureLod(windSea,windUV(p),0.)-.5;
 float h=a.r/.76;
 return vec4(h*(1.+.85*a.w),a.gb*(1.+1.17*a.w),a.w)*energy(p);
}
`;
const breakingGL="\n// A travelling field along the breaker. Broad groups persist while\n// shorter cap ruptures give the foam and the ejected spray a common source.\nvec3 burstAt(float z,float t,float wave){\n float k=wave*.17837;\n float x=z-1.36*t;\n float group=n(vec2(.0061*x+k,.031*t+.31*k));\n float strand=n(vec2(.026*x-.031*t,.082*t+.18*group+k));\n float jet=n(vec2(.092*x+.11*strand+k,.177*t-.066*x));\n float push=.51*group+.33*strand+.16*jet;\n float plume=smoothstep(.408,.618,push);\n float shred=smoothstep(.345,.675,.55*jet+.45*strand);\n return vec3(plume,shred,smoothstep(.45,.676,.42*push+.32*jet+.26*strand));\n}\n";

// Periodic foam material. R holds turbulent height, G the air/water
// openings, B oblique lighting, A fine froth. Own seed keeps the sea unchanged.
function makeFroth(){
 const N=1024, mask=N-1;
 let state=256741;
 function rnd(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const shape=new Float32Array(N*N),holes=new Float32Array(N*N),fine=new Float32Array(N*N);
 const at=(x,y)=>(x&mask)+((y&mask)<<10);
 function cells(field,count,low,high,amplitude,bubbles){
  for(let i=0;i<count;i++){
   const x=rnd()*N,y=rnd()*N,r=low+(high-low)*rnd()**2;
   const sx=1/r,sy=sx*(.69+.79*rnd()),angle=6.283*rnd();
   const co=Math.cos(angle),si=Math.sin(angle),extent=Math.ceil(1.5*r);
   const strength=amplitude*(.52+.48*rnd());
   for(let j=-extent;j<=extent;j++){
    const v=Math.floor(y)+j-y;
    for(let k=-extent;k<=extent;k++){
     const u=Math.floor(x)+k-x;
     const a=(co*u+si*v)*sx,b=(co*v-si*u)*sy;
     const d=a*a+b*b;
     if(d>=1)continue;
     const l=at(Math.floor(x)+k,Math.floor(y)+j);
     if(bubbles)field[l]=Math.max(field[l],strength*smooth(Math.min(1,(1-d)*1.9)));
     else field[l]+=strength*(1-d)*(1-d);
    }
   }
  }
 }
 cells(shape,795,13,66,.38,false);
 cells(shape,4950,6,28,.34,false);
 cells(shape,29500,2.8,11,.255,false);
 cells(shape,112000,1.2,5,.23,false);
 cells(holes,2220,4,21,1,true);
 cells(holes,14300,1.4,8,.92,true);
 cells(holes,36500,1,3.2,.72,true);
 cells(fine,141000,.78,4.1,.84,false);
 // Lace around the edges of draining patches, with broken bubble rims.
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=at(x,y);
  const grad=Math.hypot(holes[at(x-1,y)]-holes[at(x+1,y)],holes[at(x,y-1)]-holes[at(x,y+1)]);
  const bead=Math.min(1,grad*2.6)*(.39+.61*rnd());
  fine[i]+=.83*bead;
  shape[i]=shape[i]*(1-.45*holes[i])+.38*bead;
 }
 const data=new Uint8Array(N*N*4);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=at(x,y),j=i*4;
  const slope=(shape[at(x-2,y-3)]-shape[at(x+2,y+3)])*.85+
   (shape[at(x-6,y-9)]-shape[at(x+6,y+9)])*.39+
   (fine[at(x-1,y-1)]-fine[at(x+1,y+1)])*.25;
  data[j]=255*(1-Math.exp(-1.32*shape[i]));
  data[j+1]=255*holes[i];
  data[j+2]=clamp(127+205*slope,0,255);
  data[j+3]=255*(1-Math.exp(-1.52*fine[i]));
 }
 const tex=own(gl.createTexture(),gl.deleteTexture);
 gl.activeTexture(gl.TEXTURE15);gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,N,N,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.activeTexture(gl.TEXTURE0);return tex;
}
const airyTexture=makeFroth();

// ── One displacement function shared by rendering and spatial queries ──
const sunlightGL=`
vec2 sunFootprint(vec3 world){
 return (world.xz-eye.xz-mix(vec2(5.,-20.),forward.xz*12.,freeLook)-world.y*sun.xz/sun.y)/vec2(73.,91.);
}
`;
// Cubic B-spline weights. Pair adjacent positive weights so a 4x4
// transport stencil costs four linear samples, even on WebGL2.
const shoreSpline=`
const vec2 shoreSize=vec2(208.,156.);
vec4 cubicBasis(float t){
 float u=1.-t;
 return vec4(u*u*u,4.-3.*t*t*(2.-t),4.-3.*u*u*(2.-u),t*t*t)/6.;
}
vec4 coastalSample(highp sampler2D fieldMap,vec2 uv){
 vec2 p=uv*shoreSize-.5, t=fract(p);
 vec4 x=cubicBasis(t.x), z=cubicBasis(t.y);
 vec2 w=vec2(x.z+x.w,z.z+z.w);
 vec2 a=(floor(p)-.5+vec2(x.y,z.y)/(1.-w))/shoreSize;
 vec2 b=(floor(p)+1.5+vec2(x.w,z.w)/w)/shoreSize;
 return mix(mix(textureLod(fieldMap,a,0.),textureLod(fieldMap,vec2(b.x,a.y),0.),w.x),
            mix(textureLod(fieldMap,vec2(a.x,b.y),0.),textureLod(fieldMap,b,0.),w.x),w.y);
}
`;
const waterVS="uniform bool pointQuery;\n"+sunlightGL+coast+tidesGL+reefGL+windGL+shoreSpline+`
layout(location=0) in vec2 stIn;
out vec3 pos,S;
out vec4 info;
out float waterDepth;
out vec4 shoreDrift;
out vec4 breaking;
out vec2 confluence;
out float sinceHit,boreDistance,crestHeight;
uniform vec2 gridCentre;
out vec2 material;
vec4 cubicDerivative(float t){
 float u=1.-t;
 return .5*vec4(-u*u,3.*t*t-4.*t,4.*u-3.*u*u,t*t);
}
// Reconstruct height and breaker compression together. Differentiate
// the very same surface, including the sideways motion of the crest.
vec2 shoreProfile(vec2 uv,out vec2 dx,out vec2 dz){
 vec2 p=uv*shoreSize-.5,t=fract(p);
 ivec2 base=ivec2(floor(p))-1;
 vec4 x=cubicBasis(t.x),z=cubicBasis(t.y);
 vec4 gx=cubicDerivative(t.x),gz=cubicDerivative(t.y);
 vec2 sum=vec2(0.);
 dx=vec2(0.);dz=vec2(0.);
 for(int j=0;j<4;j++){
  vec2 row=vec2(0.),slope=vec2(0.);
  for(int i=0;i<4;i++){
   vec2 value=texelFetch(shoals,clamp(base+ivec2(i,j),ivec2(0),ivec2(shoreSize)-1),0).wz;
   row+=value*x[i]; slope+=value*gx[i];
  }
  sum+=row*z[j]; dx+=slope*z[j]; dz+=row*gz[j];
 }
 dx/=.28; dz/=.88;
 return sum;
}
void main(){
 vec2 g=stIn*2.-1.;
 float u=abs(g.y);
 float farZ=max(0.,(u-.81)/.19);
 float outX=max(0.,(abs(g.x)-.55)/.45);
 vec2 p=eye.xz+vec2(g.x*(53.+122.*g.x*g.x+610.*outX*outX*outX),-g.y*(46.+73.*u*u+612.*farZ*farZ*farZ));
 // Sample program supplies material coordinates instead of normalized grid vertices.
 if(pointQuery)p=stIn;
 vec2 tc=chart(p);
 float w=endless>.5?0.:local(p);
 vec4 q=vec4(4.,0.,0.,0.);
 vec2 profile=vec2(0.),gx=vec2(0.),gz=vec2(0.);
 if(w>0.){
  q=coastalSample(liquid,tc);
  profile=shoreProfile(tc,gx,gz);
 }
 vec3 swell=swellAt(p,clock);
 float cap=profile.y;
 float foam=q.w;
 float depth=mix(4.,q.x,w);
 float thin=smoothstep(.0,.32,depth);
 float noise=textureLod(field,.083*p+vec2(.021,-.015)*clock,2.97).r;
 float chop=thin*(.029+.095*cap+.044*foam);
 vec2 r=vec2(dot(p,vec2(1.36,.77))+clock*3.1,dot(p,vec2(-2.42,1.88))+4.31*clock);
 float elev=profile.x+chop*(noise-.5)+thin*dot(vec2(.028,.017),sin(r));
 vec2 tilt=thin*(.028*vec2(1.36,.77)*cos(r.x)+.017*vec2(-2.42,1.88)*cos(r.y));
 float live=smoothstep(.12,.83,q.x);
 float bore=cap*live;
 float reach=.082+.036*(noise-.5)-.019*sin(p.y*1.86+clock*2.1);
 float fold=reach*bore;
 float lean=smoothstep(.08,.82,gx.x)*thin*smoothstep(.17,1.6,-q.y);
 float rise=lean*sat((profile.x+.2)*.91);
 p.x-=w*(fold+.025*rise);
 elev+=.031*rise;
 vec2 hSlope=vec2(gx.x,gz.x)+tilt+(.136*thin*(noise-.5)+live*reach*(.18+.28*noise))*vec2(gx.y,gz.y);
 float sx=hSlope.x/max(.48,1.-live*reach*gx.y);
 float sz=hSlope.y+sx*live*reach*gz.y;
 // Oblique long-period surface chop, independent of the breaking wave.
 vec3 shortSea=shortWaves(p,clock);
 float seas=.76*shortSea.x;
 float strength=smoothstep(.24,1.9,depth)*mix(.27,1.,smoothstep(4.,31.,p.x));
 vec4 wind=windSample(p)*strength;
 float height=mix(swell.x+seas,elev+fold*(.18+.28*noise),w);
 material=p;
 vec2 delta=vec2(0.);
 breaking=vec4(0.);
 sinceHit=-2.;boreDistance=0.;crestHeight=0.;
 if(blueWater<.5){
  delta=motion(p,clock,breaking);
  sinceHit=sectionTime;
  crestHeight=sectionHeight;
  boreDistance=breaking.x+delta.x-sectionBow;
 }
 waterDepth=endless>.5?6.:mix(min(depth,height-bed(p)),6.,smoothstep(19.,41.,p.x));
 p.x+=delta.x;
 confluence=vec2(0.);
 vec2 seaAt=material;
 float weld=0.;
 if(daylight>.5){
  float u=breaking.x+delta.x;
  float landed=smoothstep(.50,.78,breaking.w);
  confluence=vec2(u+16.35,landed);
  if(abs(u+16.35)<5.&&breaking.w>.32&&breaking.w<.98&&breaking.y>.36){
    // Horizontal position of the sheet and the underlying water in this slice.
    vec2 origin=material-vec2(breaking.x,0.);
    vec4 ignored;
    vec2 lip=motion(origin-vec2(1.68,0.),clock,ignored)-vec2(1.68,0.);
    float floorD=lip.x;
    vec2 trough=motion(origin+vec2(floorD,0.),clock,ignored);
    floorD-=trough.x;
    trough=motion(origin+vec2(floorD,0.),clock,ignored);
    float blend=(1.-smoothstep(.81,.96,breaking.w))*smoothstep(.32,.43,breaking.w)
                *(1.-smoothstep(3.6,5.,abs(u+16.35)));
    float gap=lip.y-trough.y;
    confluence=mix(confluence,vec2(u-lip.x,1.-smoothstep(-.27,.036,gap)),blend);
    // Apply the same short-wave displacement to both sides as the tip
    // meets the trough, instead of sampling two unrelated FFT phases.
    weld=blend*(1.-smoothstep(.0,2.26,delta.y-trough.y))*(1.-smoothstep(.15,1.92,abs(u-lip.x)));
    seaAt=mix(material,origin+vec2(floorD+u-lip.x,0.),weld);
  }
 }
 if(daylight>.5){
  float sharedWave=smoothstep(.32,.79,breaking.w)*smoothstep(-18.,-12.,breaking.x)*(1.-smoothstep(.6,6.,breaking.x));
  // The thin edge needs the same short-wave phase on either side.
  // Compress its texture coordinate continuously toward the tip at contact.
  if(freeLook>.5){
   float lip=breaking.x+1.68;
   float gather=(1.-smoothstep(.0,1.48,abs(lip)))*smoothstep(.07,.36,breaking.w);
   seaAt.x-=lip*gather*(1.-weld);
  }
  seaAt=mix(seaAt,p,sharedWave);
  // Once submerged, the former top and bottom of the lip must sample
  // the same shallow-water elevation at their common physical location.
  float settled=sharedWave*smoothstep(.49,.89,breaking.w);
  if(endless<.5&&settled>0.&&p.x<48.){
   float shore=local(p);
   vec2 tx,tz;
   tc=mix(tc,chart(p),settled);
   vec2 profileHere=shoreProfile(chart(p),tx,tz);
   float zeta=profileHere.x;
   // Re-evaluate steepness and the foam source where this vertex
   // lands. Transport the gradient through the displacement below.
   sx=mix(sx,tx.x,settled);
   sz=mix(sz,tz.x,settled);
   cap=mix(cap,profileHere.y,settled);
   q=mix(q,coastalSample(liquid,chart(p)),settled);
   foam=q.w;
   waterDepth=mix(waterDepth,q.x,shore*settled);
   height=mix(height,mix(swell.x+seas,zeta,shore),settled);
   w=mix(w,shore,settled);
  }
  weld=max(weld,sharedWave);
 }
 float face=1.-.62*smoothstep(1.,5.,delta.y)*(1.-.84*smoothstep(1.,16.,breaking.x));
 if(weld>0.&&fftOn<.5){height=mix(height,swellAt(seaAt,clock).x+.76*shortWaves(seaAt,clock).x,weld);wind=windSample(seaAt)*strength;}
 wind*=face;

 if(fftOn>.5){
  vec4 large=textureLod(displacements,vec3(seaAt/220.+.5/256.,0.),0.);
  // Remove sub-grid chop from the outline of a foaming bore.
  // Its small waves are still resolved by the fragment slope spectrum.
  vec4 mid=textureLod(displacements,vec3(seaAt/41.+.5/256.,1.),w*(.74+.86*cap));
  float carrier=1.-.52*breaking.y*bell((breaking.x+.45)/4.35);
  carrier=mix(carrier,1.,weld);
  vec3 displacement=(large.xyz-.5)*4.2*(1.-w)*carrier+(mid.xyz-.5)*1.55*strength*face;
  height+=delta.y+displacement.x-(swell.x+seas)*(1.-w);
  p+=displacement.yz;
 }else{
  height+=delta.y+wind.x;
  p-=.27*wind.yz;
 }
 if(daylight>.5&&sinceHit>0.){
  height+=breaking.y*bankLift(p,clock,sinceHit,boreDistance);
 }
 if(blueWater>.5)height+=trailAt(p).x;
 pos=vec3(p.x,height,p.y);
 #ifdef SUN_VIEW
 gl_Position=vec4(sunFootprint(pos)*2.,-pos.y/18.,1.);
 #else
 info=vec4(q.yz,foam,cap)*w;
 // Carry the tracers on the solver grid before horizontal displacement.
 // Reading them here also keeps cubic filtering out of the pixel pass.
 shoreDrift=vec4(0.);
 if(w>0.&&waterDepth<5.)shoreDrift=w*coastalSample(traces,tc);
 vec2 slope=mix(swell.yz,vec2(sx*(1.+.13*lean),sz),w);
 if(fftOn>.5)slope=w*vec2(sx*(1.+.13*lean),sz);
 else slope+=.76*(1.-w)*shortSea.yz+wind.yz;
 S=normalize(vec3(-slope.x,1.,-slope.y));
 if(blueWater<.5 && (endless>.5|| (material.x>0. && material.x<295. && material.y> -164.)) && (breaking.y>0.||delta.y>.0001)){
  vec4 tmp;
  vec2 X=(motion(material+vec2(.033,0.),clock,tmp)-motion(material-vec2(.033,0.),clock,tmp))/.066;
  vec2 Z=(motion(material+vec2(0.,.044),clock,tmp)-motion(material-vec2(0.,.044),clock,tmp))/.088;
  float linked=daylight*smoothstep(.49,.89,breaking.w)*weld*w;
  vec2 grad=slope+linked*slope.x*vec2(X.x,Z.x);
  S=normalize(cross(vec3(Z.x,Z.y+grad.y,1.),vec3(1.+X.x,X.y+grad.x,0.)));
 }
 gl_Position=VP*vec4(pos,1.);
 #endif
}`;
const sunMesh=grid(352,320);
const lightSurface=targetSurface(true,true);
const sunView=program('파도 입사광','#define SUN_VIEW 1\n'+waterVS,`
in vec3 pos;
out vec4 color;
void main(){color=vec4(.5+pos.y/36.,0.,0.,1.);}
`);

// ── Light transmission ──
// All lengths in metres. This relief is world-locked so a wave moving
// across a sandbar refracts a stationary image of the bottom.
const surfOpticsGL = `
float seaBedDepth(vec2 p) {
 vec2 swells=vec2(sin(.037*p.x+.021*p.y),cos(.029*p.y-.061*p.x));
 return 5.55+dot(swells,vec2(1.3,.51))+1.16*(n(p*.012)-.5);
}
vec3 transmittedBed(vec3 sand,float path,float sunPath,float power,float focus){
 vec3 attenuation=exp(-vec3(.704,.204,.169)*(path+sunPath));
 vec3 deep=vec3(.00031,.011,.029)+vec3(.0006,.024,.043)*power;
 vec3 fill=deep*(1.-exp(-vec3(.7,.48,.36)*path));
 vec3 light=sand*vec3(.95,.81,.63)*(.52+1.38*focus)*power;
 return fill+light*attenuation;
}
// At the overhang the second interface is air. Trace the transmitted
// ray back out of the thin sheet and sample the current sky in that
// direction. A zero vector from refract means total internal reflection.
vec3 throughLip(vec3 inside,vec3 N,vec3 T,vec3 B,vec2 slope,vec2 location,
                float lengthInWater,float coverage,vec3 radiance){
 vec2 offset=location*.38+vec2(-.25*clock,.055*clock);
 vec2 wrinkle=textureLod(field,offset,.65).gb-.5;
 vec2 exitSlope=.24*wrinkle-.42*slope;
 vec3 exitN=normalize(N+T*exitSlope.x+B*exitSlope.y);
 vec3 outRay=refract(inside,exitN,1.333);
 if(outRay.y<=.002)return radiance;
 vec2 skyUV=vec2(.5+atan(outRay.x,-outRay.z)*.15915494,asin(sat(outRay.y))*.63661977);
 vec3 backdrop=textureLod(skyRadiance,skyUV,.18).rgb*36.;
 vec3 pass=exp(-vec3(3.85,.92,.76)*lengthInWater);
 float light=smoothstep(.002,.165,outRay.y)*(1.-coverage);
 return radiance+min(backdrop,vec3(1.62))*pass*(.63*light);
}
`

// ── Water surface, transmission, glints and foam ──
const nearWater=program('Ocean',waterVS,sunlightGL+coast+breakingGL+lipGL+`
uniform sampler2D windSea,ripples,sunMap;
uniform highp sampler2DArray displacements,gradients;
const float fftOn=0.;
uniform sampler2D trailMap;
uniform vec2 wakeOrigin;
vec3 trailAt(vec2 p){
 vec2 uv=(p-wakeOrigin)/16.;
 return textureLod(trailMap,uv+.50390625,0.).xyz*(1.-smoothstep(.37,.49,max(abs(uv.x),abs(uv.y))))*blueWater;
}
uniform sampler2D sceneMirror,foamTex,skyRadiance;
${surfOpticsGL}
uniform bool useOriginal;
uniform vec2 viewport;
in vec3 pos,S;
in vec4 info;
in float waterDepth;
in vec4 shoreDrift;
in vec4 breaking;
in vec2 confluence;
in float sinceHit,boreDistance,crestHeight;
in vec2 material;
layout(location=0) out vec4 color;
layout(location=1) out vec4 currentUV;
// Entrained air from separate points on the crest. Trace each plume
// back to its origin, then spread and attenuate it under the surface.
float entrainedAir(float below,float lane,vec2 refracted){
 float lag=.26*below;
 float release=clock-lag;
 vec2 flow=vec2(lane-.69*clock,below-3.1*clock);
 vec4 eddy=texture(field,flow*vec2(.062,.039));
 vec4 fray=texture(field,flow*vec2(.241,.134)+.068*eddy.r);
 float u=lane-.69*clock+refracted.x*(.27+.11*below)
       +(.31+.49*below)*(eddy.r-.5)+(.14+.091*below)*(fray.r-.5);
 float base=floor(u/1.64);
 float aerated=0.;
 for(int j=-1;j<=1;j++){
  float id=base+float(j);
  vec3 h=fract(vec3(id+23.38,id+51.1,id+89.7)*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  vec3 seed=fract((h.xxy+h.yzz)*h.zyx);
  float pulse=.5+.5*sin(seed.x*6.283+(1.65+seed.z)*release);
  float vigor=smoothstep(.25,.82,.48*seed.z+.52*pulse);
  float reach=.5+vigor*(1.18+4.17*seed.y);
  float depth=below/reach;
  float width=(.045+.26*seed.x)*(.90+.52*min(depth,1.))*(.79+.42*pulse);
  float d=u-1.64*(id+seed.y)-below*(seed.x-.5)*.32+.056*below*sin(id*4.12+release*1.9);
  float stream=exp(-d*d/(width*width));
  float branch=(d-(seed.z-.5)*(.42+.21*below))/width;
  stream+=.48*exp(-2.6*branch*branch);
  float dissolve=1.-smoothstep(.33,1.14,depth+.49*(fray.r-.5));
  float flowRate=smoothstep(.24,.65,.64*fray.r+.36*eddy.r);
  float softCut=1.-smoothstep(1.23,1.63,abs(u-1.64*(id+seed.y)));
  aerated+=vigor*stream*dissolve*mix(.49,1.03,flowRate)*softCut;
 }
 return sat(aerated*(.54+.9*fray.r+.45*(eddy.r-.5)));
}
void main(){
 vec2 p=pos.xz;
 float depth=waterDepth;

 vec4 displacement=shoreDrift;
 float weight=.5-.5*cos(6.2831853*fract((clock+17.55)/3.));
 // A horizontal projection stretches the classic foam into a curtain.
 // Include the rise of the face in the transported surface coordinates.
 vec2 surfaceUV=p;
 if(useOriginal&&blueWater<.5){
  surfaceUV.x+=.78*pos.y*(1.-smoothstep(3.1,4.25,depth));
  displacement*=.64;
 }
 vec2 uvA=surfaceUV-displacement.xy,uvB=surfaceUV-displacement.zw;
 float cap=info.w,foam=info.z;
 float drift=mix(f(uvB*.22),f(uvA*.22),weight);
 float tracer=mix(f(uvB*.66),f(uvA*.66),weight);
 float cell=mix(f(uvB*1.66),f(uvA*1.66),weight);
 float thin=smoothstep(.0,.36,depth);
 vec3 ray=normalize(pos-eye);
 vec4 a=texture(field,p*vec2(.063,.087)+vec2(.043,.012)*clock);
 vec4 b=texture(field,p*vec2(.14,.26)+vec2(-.063,.049)*clock);
 vec4 c=texture(field,p*vec2(.46,.63)+vec2(.113,.041)*clock);
 vec4 d=texture(field,p*vec2(.86,1.56)+vec2(-.076,.11)*clock);
 vec2 tiny=.133*(a.gb-.5)+.112*(b.gb-.5)+.125*(c.gb-.5)+.091*(d.gb-.5);
 vec3 geo=normalize(cross(dFdx(pos),dFdy(pos)));
 float offshoreMask=smoothstep(.15,2.7,depth)*mix(.6,1.,smoothstep(5.,34.,p.x));
 float span=breaking.y*(1.-smoothstep(17.,30.,abs(breaking.x)));
 float dist=breaking.x;
 // The thick seaward side reflects the sky instead of glowing like a thin lip.
 float backSlope=smoothstep(.0,14.,dist);
 span*=1.-.88*backSlope;
 vec2 flow=vec2((dist+.46*pos.y)*.048-.174*clock,material.y*.083+.012*clock);
 float gust=f(.023*material+vec2(.016,.006)*clock);
 flow+=.021*vec2(a.r,b.r)+.045*gust;
 vec4 ribs=texture(field,flow+.021*a.r);
 vec4 fleck=texture(field,flow*vec2(4.,2.7)+.05*ribs.r);
 // Short cross seas and wind ripples travel at different phase speeds.
 vec2 plane=vec2(material.x+.58*pos.y,material.y);
 vec4 capillary=texture(field,vec2(.35*plane.x-.14*plane.y,.094*plane.x+.15*plane.y)+vec2(.24,.041)*clock+.034*ribs.r);
 vec4 scud=texture(field,vec2(-.34*plane.x+.36*plane.y,.56*plane.x+.48*plane.y)+vec2(-.164,.21)*clock+.07*capillary.r);
 vec2 swept=vec2(p.x+.48*pos.y+.37*clock,p.y-.19*clock);
 vec4 crosswind=texture(field,vec2(.067*swept.x+.031*swept.y,.158*swept.y-.11*swept.x)+.045*a.r);
 // Tilt fine waves with the carrier. The mip chain suppresses distant glitter.
 vec2 swellUV=(material+.43*vec2(n(.012*material+.018*clock),n(.018*material-.024*clock)))/32.;
 vec4 smallSea=texture(windSea,swellUV)-.5;
 vec2 windP=plane+.38*smallSea.gb+.22*vec2(a.r,gust);
 vec4 shortWave=texture(ripples,windP/3.65)-.5;
 mat2 rot=mat2(.6,.8,-.8,.6);
 vec4 shimmer=texture(ripples,rot*windP/1.38+vec2(.034,-.08)*clock)-.5;
 float windSpeed=.61+.85*gust;
 vec2 detail=shortWave.gb*(1.+shortWave.a)+.64*(shimmer.gb*rot);
 vec4 facets=texture(field,windP*vec2(.25,.43)+vec2(.12,-.21)*clock+.034*shimmer.r);
 vec2 broken=.56*tiny+.084*(crosswind.gb-.5)+.086*(capillary.gb-.5)+.076*(scud.gb-.5)+.14*(facets.gb-.5)
             -windSpeed*detail*(.93-.37*smoothstep(.9,4.6,pos.y));
 tiny=mix(tiny,broken,offshoreMask);
 // Use only evolving wave slopes to perturb the clear-water reflection.
 vec2 seaSlope=-detail*.66;
 float fftFoam=0.,variance=0.;
 if(fftOn>.5){
  vec2 halfPixel=vec2(.5/256.);
  vec4 lo=texture(gradients,vec3(material/220.+halfPixel,0.));
  vec4 med=texture(gradients,vec3(material/41.+halfPixel,1.));
  vec4 hi=texture(gradients,vec3(plane/7.3+halfPixel,2.));
  vec4 spray=texture(gradients,vec3(rot*plane/2.9+halfPixel,2.));
  float localSea=endless>.5?0.:(1.-smoothstep(35.,46.,material.x))*smoothstep(-89.,-66.,material.y)*(1.-smoothstep(39.,46.,material.y));
  float g=1.12+.68*(gust-.5);
  float faceFilter=1.-.63*smoothstep(1.,5.,pos.y)*(1.-.84*backSlope);
  vec2 s0=(lo.xy-.5)*2.7,s1=(med.xy-.5)*2.7,s2=(hi.xy-.5)*2.7,s3=(spray.xy-.5)*2.7;
  float midW=smoothstep(.24,1.9,depth)*mix(.27,1.,smoothstep(4.,31.,material.x))*faceFilter;
  vec2 slopes=s0*(1.-localSea)+s1*midW+g*(s2+.37*(s3*rot))*mix(.42,1.,faceFilter);
  seaSlope=-(s0*(1.-localSea)+s1*midW+.72*(s2+.31*(s3*rot))*mix(.44,1.,faceFilter));
  float v0=max(0.,lo.z*1.25-dot(s0,s0));
  float v1=max(0.,med.z*1.25-dot(s1,s1));
  float v2=max(0.,hi.z*1.25-dot(s2,s2));
  variance=clamp(v0*.42+v1*midW*midW+g*g*v2,0.,.12);
  tiny=mix(tiny,-.75*slopes+.113*(facets.gb-.5)+.069*(scud.gb-.5),smoothstep(.02,.91,depth));
  float f0=texture(displacements,vec3(material/220.+halfPixel,0.)).a;
  float f1=texture(displacements,vec3(material/41.+halfPixel,1.)).a;
  float f2=texture(displacements,vec3(material/7.3+halfPixel,2.)).a;
  fftFoam=max(.9*f0*(1.-localSea),max(f1*midW,.32*f2))*offshoreMask;
  smallSea=vec4((lo.w-.16)*.5,s1,med.w*.89);
 }
 if(blueWater>.5){
  vec2 e=vec2(.125,0.);
  tiny-=vec2(trailAt(p+e.xy).x-trailAt(p-e.xy).x,trailAt(p+e.yx).x-trailAt(p-e.yx).x)*4.;
  fftFoam=max(fftFoam,trailAt(p).z);
 }
 // Surface streaks run down the face; filter in material space so
 // that distant spray and highlights stay stable as the eye travels.
 vec2 runoff=vec2((dist+.36*pos.y)*.093-.28*clock,.53*material.y+.042*clock);
 runoff+=vec2(.032*gust,.068*ribs.r+.015*c.r);
 vec4 striae=texture(field,runoff);
 vec4 thread=texture(field,runoff*vec2(2.8,3.7)+.027*striae.r);
 float sheet=span*smoothstep(-10.,-2.,dist)*(1.-smoothstep(1.,9.,dist));
 tiny+=sheet*(vec2(.049,.136)*(striae.gb-.5)+vec2(.048,.092)*(thread.gb-.5));
 if(dot(S,geo)<0.)geo=-geo;
 // Keep geometric face normals only on the curled offshore sheet.
 // Shore lighting and glints must not expose the triangle diagonals.
 vec3 smoothN=normalize(S);
 geo=normalize(mix(smoothN,geo,max(blueWater,smoothstep(27.,47.,material.x)*.36*span)));
 vec3 bend=normalize(mix(smoothN,geo,.18+.42*cap-.14*span));
 vec3 along=normalize(vec3(bend.y,-bend.x,.001));
 vec3 fine=mix(vec3(tiny.x,0.,tiny.y),along*tiny.x+cross(along,bend)*tiny.y,offshoreMask);
 vec3 N=normalize(bend+fine*(.31+thin+.7*foam)*(1.-daylight*(.34+.39*span)));
 // At grazing angles the next wind facet obscures back-facing normals.
 float edgeOn=max(0.,dot(ray,N));
 N=normalize(N-ray*(edgeOn*1.78));
 vec3 refl=reflect(ray,N);
 float fresnel=.022+.978*pow(1.-sat(dot(-ray,N)),5.);
 vec3 skyCol=mix(vec3(.06,.24,.32),sky(refl),smoothstep(-.13,.23,refl.y));
 vec3 sea=mix(vec3(.016,.37,.388),vec3(.012,.145,.254),smoothstep(.32,4.55,depth));
 float front=sat(-N.x*.91);
 sea+=vec3(.024,.182,.17)*front*(.57+.6*drift);
 sea*=.81+.23*a.r+.13*b.r;
 float crest=smoothstep(1.35,8.35,pos.y);
 float glow=pow(sat(dot(ray,sun)),3.);
 float shafts=f(vec2(material.y*.035,(dist-pos.y)*.023-.072*clock)+.047*ribs.r);
 float cloudlet=.26*ribs.r+.26*shafts+.18*a.r+.15*fleck.r+.15*capillary.r;
 vec3 wall=mix(vec3(.009,.106,.18),vec3(.012,.245,.325),smoothstep(-.7,3.1,pos.y));
 wall+=vec3(.027,.313,.288)*crest*(.38+.74*crest)*(.55+.77*glow)*(.19+1.5*cloudlet);
 wall+=vec3(.016,.099,.118)*(shafts-.45)+vec3(.014,.061,.075)*(scud.r-.5);
 wall*=.76+.34*cloudlet+.22*sat(N.y);
 wall+=vec3(.005,.055,.051)*(.5+cloudlet);
 wall*=1.+sheet*(.39*(striae.r-.5)+.18*(thread.r-.5));
 wall+=vec3(.14,.21,.21)*smoothstep(.63,.89,cloudlet+.085*(fleck.a-.5));
 float shade=exp(-pow(abs((dist+6.)/5.3),2.))*breaking.z;
 wall*=1.-.41*shade;
 wall*=.69+.26*gust+.22*sat(N.y)+.19*crosswind.r;
 float shadow=smoothstep(.13,.82,breaking.z)*(1.-smoothstep(.25,4.8,pos.y));
 wall*=1.-.31*shadow;
 wall+=vec3(.012,.058,.06)*smoothstep(.06,.64,pos.y)*smoothstep(.24,.82,crosswind.r);
 sea*=1.-offshoreMask*(.24-.25*gust);
 sea=mix(sea,wall,span);
 float sandVis=1.-smoothstep(.02,.58,depth);
 vec3 base=mix(sea,vec3(.394,.358,.291),sandVis);
 vec3 result=mix(base,skyCol,min(.91,.091+fresnel*(.82-.18*offshoreMask)));
 result+=offshoreMask*vec3(1.,.854,.68)*.46*pow(sat(dot(refl,sun)),13.)*(.93-.64*front);
 float l=sat(dot(N,normalize(sun-ray)));
 result+=mix(vec3(1.,.969,.859),vec3(1.,.87,.66),deepSea)*(1.27*pow(l,755.)+.086*pow(l,59.));
 result+=vec3(1.,.89,.69)*span*(.31*pow(l,38.)+.38*pow(l,143.)+.61*pow(l,388.))*(1.-.53*front);
 // The trough sees the dark back of the next swell. Restrict skylight
 // to unoccluded directions and separate sun glitter from sky reflection.
 float filmDepth=smoothstep(.37,3.4,depth);
 float heightBand=smoothstep(-.48,1.08,pos.y+.82*smallSea.r+.27*shortWave.r);
 float comb=smoothstep(.018,.26,smallSea.w+.51*shortWave.w);
 float ridgeLight=.32*heightBand+.44*comb+.24*sat(dot(N,sun));
 vec3 blue=mix(vec3(.012,.254,.265),vec3(.011,.085,.124),filmDepth);
 blue+=mix(vec3(.012,.114,.124),vec3(.004,.179,.153),filmDepth)*ridgeLight;
 blue*=.68+.32*gust+.27*crosswind.r;
 float shoulder=smoothstep(.45,3.8,pos.y)*(1.-.94*backSlope);
 vec3 through=mix(blue,wall,span*(.34+.66*shoulder));
 float trench=span*(1.-smoothstep(-.73,.6,pos.y));
 float mask=smoothstep(-.09,.24,refl.y-.10*trench);
 float facing=sat(dot(-ray,N));
 vec3 rim=mix(vec3(.051,.126,.166),vec3(.066,.094,.121),deepSea);
 vec3 zenith=mix(vec3(.23,.409,.54),vec3(.237,.303,.39),deepSea);
 vec3 lowSky=mix(vec3(.756,.821,.807),vec3(.862,.683,.49),deepSea);
 vec3 env=mix(rim,mix(lowSky,zenith,smoothstep(.0,.66,refl.y)),mask);
 float envF=.035+.93*pow(1.-facing,4.45-3.*sqrt(variance))/(1.+7.*variance);
 float direct=sat(dot(sun,refl));
 float facingLight=sat(dot(sun,N));
 vec3 sunTint=mix(vec3(1.,.955,.824),vec3(1.,.783,.545),deepSea);
 if(endless>.5&&dusk<.5)sunTint=vec3(.54,.321,.154);
 float footprint=length(fwidth(plane));
 float rough=.0026+.011*min(1.,footprint*1.55)+.29*variance;
 float spark=.013*rough/pow(rough+1.-direct,2.);
 float glowPath=.64*pow(direct,42.)+.25*pow(direct,8.);
 float exposure=(.47+.85*envF)*smoothstep(-.025,.158,facingLight)*(1.-.65*trench);
 vec2 screen=gl_FragCoord.xy/viewport;
 vec2 bendUV=vec2(dot(N,right),dot(N,forward))*.085;
 vec2 uv=screen+bendUV*(1.-shoulder);
 vec4 shoreLight=textureLod(sceneMirror,uv,clamp(6.*sqrt(variance)+.54,0.,5.));
 float visibility=smoothstep(0.,.05,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 float mirrorWeight=visibility*(1.-shoulder)*smoothstep(-.07,.2,refl.y);
 env=mix(env,min(shoreLight.rgb,vec3(1.3)),mirrorWeight*mix(.74,.29,deepSea));
 vec3 liquidLight=mix(through,env,envF*(1.-.41*trench));
 float path=pow(sat(dot(normalize(ray.xz),normalize(sun.xz))),17.);
 float glitter=smoothstep(.3,.89,facets.r+.36*shimmer.a+.18*(scud.a-.5));
 liquidLight+=sunTint*exposure*(spark+glowPath);
 liquidLight+=sunTint*deepSea*path*(.16+.46*glitter)*(.12+.88*pow(direct,4.))*sat(N.y);
 liquidLight+=deepSea*vec3(.037,.029,.022)*(.55+.45*crosswind.r);
 liquidLight+=vec3(.05,.14,.143)*comb*sat(-N.x)*(.52+.48*glow);
 result=mix(result,liquidLight,offshoreMask);
 vec3 lipFroth=vec3(0.);
 float lipCover=0.,lipClip=1.,foamShadow=0.,opaqueFoam=0.;
 vec3 sparkleN=N;
 if(daylight>.5){
  // Work in metres on the folded surface. Across the jet one metre
  // of parameter distance may cover several metres of airborne water.
  float roll=breaking.w;
  float faceMask=span*smoothstep(-19.8,-12.3,dist)*(1.-smoothstep(2.8,13.,dist));

  float hollow=smoothstep(-15.,-8.3,dist)*(1.-smoothstep(-2.39,-1.4,dist))*(1.-smoothstep(.58,.93,roll));
  float top=smoothstep(-.8,8.7,pos.y);
  float deepWall=exp(-pow(abs(dist+6.85)/3.68,2.))*breaking.z;
  // Project along the falling sheet in metres. Using the compressed
  // cross-section coordinate here used to smear highlights down the lip.
  float endWeight=span*smoothstep(.046,.19,roll)*(1.-smoothstep(.55,.84,roll));
  float fraction=sat(dist< -1.68?(dist+3.65)/1.97:-dist/1.68);
  float jetMask=endWeight*smoothstep(-3.91,-3.25,dist)*(1.-smoothstep(-.42,.27,dist));
  vec2 sheetSlope=vec2(0.);
  float breakup=0.,foamShade=0.,entrained=0.;
  vec2 sheetFootprint=fwidth(vec2(material.y,.78*pos.x+.625*pos.y));
  if(jetMask>.0001){
   vec2 split=lipBreak(material.y,clock);
   float lane=material.y-.84*clock;
   float down=.78*(pos.x+6.25*clock)+.625*pos.y;
   vec2 metres=vec2(lane,down+8.23*clock);
   vec2 footprint=max(sheetFootprint,vec2(.0001));
   float lod=clamp(log2(90.*max(footprint.x,footprint.y)),0.,5.);
   vec4 swirl=textureLod(field,metres*vec2(.103,.088)+vec2(.046*clock,0.),lod);
   vec2 uv=metres+.32*(swirl.gb-.5);
   vec4 folds=textureLod(field,uv*vec2(.267,.185)+.04*swirl.r,lod+.39);
   vec4 shiver=textureLod(field,rot*uv*.67-.036*clock,lod+1.12);
   vec4 bubbles=textureLod(foamTex,uv*vec2(.175,.143)+.042*(folds.gb-.5),lod);
   vec4 fizz=textureLod(foamTex,rot*metres*.53+.031*shiver.r,lod+1.45);
   float flight=sat(roll*2.);
   float edgeM=(1.-fraction)*mix(2.3,17.6,flight);
   // Dissolve the thin edge from the same material coordinate inside and out.
   float fineLane=textureLod(field,vec2(.52*lane+.14*split.y,.29*clock),1.4).r;
   float rips=textureLod(field,vec2(1.61*lane+.17*fineLane,.51*clock),1.25).r;
   float torn=smoothstep(.23,.81,.53*fineLane+.47*rips);
   float erosion=(.012+.53*torn*torn+.084*fineLane)*(.41+split.x)*smoothstep(.07,.38,flight)*(1.-smoothstep(.46,.55,roll));
   lipClip=edgeM-erosion*jetMask;
   float rim=max(0.,edgeM-erosion);
   float band=.19+1.28*split.x+.43*flight+.54*split.y;
   float lace=1.-smoothstep(.01,max(.12,band*1.86),rim);
   float density=.37*swirl.r+.27*folds.r+.13*shiver.r+.23*bubbles.r;
   float surge=smoothstep(.31,.78,density+.22*(split.x-.5));
   float strands=smoothstep(.32,.78,.50*fineLane+.31*bubbles.r+.19*fizz.a);
   float froth=.67*lace+.57*surge+.28*strands-.22*bubbles.g+.24*(fizz.r-.5);
   float skim=1.-smoothstep(.015,.08+.19*strands,rim);
   breakup=jetMask*max(.53*skim,smoothstep(.24,1.,froth)*(.29+.66*lace));
   foamShade=.5+.53*(density-.5)+.51*(bubbles.b-.5)+.39*(fizz.b-.5)-.29*bubbles.g+.13*skim;
   entrained=jetMask*lace*(.24+.52*surge+.24*split.x);
   sheetSlope=.39*(swirl.gb-.5)+.38*(folds.gb-.5)+.24*(shiver.gb-.5);
   sheetSlope+=lace*vec2(.24,.38)*(bubbles.rb-.5);
  }
  vec3 T=normalize(vec3(bend.y,-bend.x,.001));
  vec3 B=cross(T,bend);
  float strain=smoothstep(.15,.91,abs(bend.x));
  vec2 glintSlope=mix((.45-.12*strain)*seaSlope,sheetSlope,jetMask);
  vec3 facet=normalize(bend+T*glintSlope.x+B*glintSlope.y);
  // Mask facets that face away at grazing angles. They are hidden
  // by the crests in front of them, not perfect black mirrors.
  facet=normalize(facet-1.5*max(0.,dot(facet,ray))*ray);
  float grazing=-dot(facet,ray);
  float visibleCos=.5*(grazing+sqrt(grazing*grazing+.022));
  facet=normalize(facet-ray*(visibleCos-grazing));
  sparkleN=facet;
  vec3 look=reflect(ray,facet);
  float cosine=sat(-dot(ray,facet));
  float Fr=.0204+.9796*pow(1.-cosine,5.);
  // Light arrives through the wave; the first surface facing the sun
  // is shared by the wall, its shadow and the sand under the trough.
  vec2 lm=sunFootprint(pos);
  float mapWeight=1.-smoothstep(.39,.485,max(abs(lm.x),abs(lm.y)));
  vec2 scatterUV=lm;
  float coverA=36.*(textureLod(sunMap,.5+scatterUV,3.58).r-.5)-pos.y;
  float coverB=36.*(textureLod(sunMap,.5+scatterUV,4.88).r-.5)-pos.y;
  float cover=mapWeight*(.42*smoothstep(.18,5.82,coverA)+.58*smoothstep(.15,6.1,coverB));
  foamShadow=cover;
  float daylightAtWater=1.-.725*cover;

  // Intersect Snell's refracted view with the same sloping beach as
  // the terrain mesh. The wet/dry solver retains its own depth.
  vec3 under=refract(ray,facet,1./1.333);
  float column=endless>.5?max(.45,pos.y+seaBedDepth(p)):max(.0,pos.y-bed(p));
  float stepDown=max(.26,-under.y);
  vec2 floorHit=p+under.xz*min(16.,column/stepDown);
  float groundPath=endless>.5?clamp((pos.y+seaBedDepth(floorHit))/stepDown,.38,32.):clamp((pos.y-bed(floorHit))/stepDown,0.,25.);
  floorHit=p+under.xz*groundPath;
  float bottomDepth=endless>.5?seaBedDepth(floorHit):max(.0,pos.y-bed(floorHit));
  float sunPath=bottomDepth*inversesqrt(1.-(1.-sun.y*sun.y)/1.777);
  vec2 bedCoord=mat2(.89,.456,-.456,.89)*floorHit;
  float dunes=f(.061*bedCoord);
  float patches=f(.013*floorHit+.035*dunes);
  float rippledSand=sin(13.4*bedCoord.x+8.*dunes+1.6*f(.31*bedCoord));
  vec3 quartz=vec3(.73,.604,.409)*(.75+.36*dunes+.12*patches+.039*rippledSand);
  vec2 net=floorHit*.155+clock*vec2(.045,.027);
  vec2 focal=texture(field,net*.41).gb-.5;
  float caustic=abs(f(net+.19*focal)-f(net.yx*1.57-.071*clock));
  float lensGain=exp(-26.*caustic)*.56-.098;
  quartz*=1.+lensGain*smoothstep(.06,.67,column)*(1.-smoothstep(2.,4.,column));
  // Two-way spectral extinction in linear light. Red dies out first.
  vec3 sigma=vec3(1.07,.344,.347);
  vec3 groundT=exp(-sigma*(groundPath+sunPath));
  vec3 ambient=vec3(.00034,.012,.033)+vec3(.00025,.031,.044)*daylightAtWater;
  vec3 bottomRadiance=quartz*groundT*daylightAtWater+
       ambient*(1.-exp(-vec3(.9,.67,.49)*groundPath));
  if(endless>.5){
   float focus=.06+.64*(1.-smoothstep(.006,.067,caustic));
   float slopeLight=smoothstep(.08,.88,-under.y);
   float light=daylightAtWater*(.39+.61*slopeLight);
   float channels=smoothstep(.25,.67,patches+.12*(dunes-.5));
   vec3 grain=quartz*(.64+.42*channels+.058*rippledSand);
   bottomRadiance=transmittedBed(grain,groundPath,sunPath,light,focus);
  }
  if(dusk>.5)bottomRadiance*=mix(vec3(.60,.51,.62),vec3(.97,.50,.28),groundT.g);
  vec3 waterBase=sqrt(max(bottomRadiance,vec3(0.)));

  // The two sides of the free sheet share a material coordinate.
  // Conservation of flux thins the lip as falling water gains speed.
  float jet=sat(dist< -1.68?(dist+3.65)/1.97:-dist/1.68);
  float freeFilm=smoothstep(-4.78,-3.52,dist)*(1.-smoothstep(-.13,1.43,dist))
       *smoothstep(.012,.159,roll)*(1.-smoothstep(.54,.92,roll));
  float normalDepth=1.09*(1.-pow(jet,3.6))*inversesqrt(1.+3.02*pow(jet*sat(2.*roll),2.));
  float waterPath=normalDepth*inversesqrt(1.-(1.-cosine*cosine)/1.777);
  float wallPath=.38+.45*max(0.,7.36-pos.y)+.29*max(0.,coverA)*mapWeight+.69*deepWall;
  float refractionCos=sqrt(1.-(1.-cosine*cosine)/1.777);
  float travel=mix(wallPath*(.825/refractionCos),.14+waterPath,freeFilm);
  vec3 forwardT=exp(-vec3(3.4,.83,.62)*travel);
  // Only the refracted incident direction varies across the thin lip.
  // Compare it to the light direction through the surface above.
  vec3 lightIn=refract(-sun,vec3(0.,1.,0.),1./1.333);
  float alignment=sat(dot(under,-lightIn));
  float scatterGain=.68+.81*alignment*alignment;
  vec3 deepLight=vec3(.0005,.014,.038)+vec3(.003,.396,.375)*forwardT*scatterGain;
  deepLight*=mix(.47,1.,daylightAtWater)*(1.-.23*deepWall);
  if(dusk>.5){
   // Thin water transmits amber through the lip. A longer optical
   // path filters it toward green and then deep indigo.
   float facingSun=pow(sat(dot(ray,sun)),8.);
   vec3 throughSun=exp(-vec3(3.7,1.33,1.05)*travel)*vec3(1.38,.562,.182);
   deepLight*=vec3(.94,.60,.69);
   deepLight+=throughSun*(.17+1.26*facingSun)*daylightAtWater*top;
  }
  // Scatter inside the water column before applying surface reflection.
  float plumeZone=faceMask*smoothstep(-9.6,-5.1,dist)*(1.-smoothstep(-3.74,.1,dist))
       *(1.-smoothstep(.16,.61,roll))*smoothstep(2.4,5.8,crestHeight);
  if(plumeZone>.001){
   float below=max(0.,crestHeight-pos.y+.37*under.y);
   float air=entrainedAir(below,material.y,under.zy+.53*vec2(fine.z,fine.x));
   float transmission=exp(-.245*below)*(.42+.58*daylightAtWater);
   vec3 bubbles=mix(vec3(.39,.51,.56),vec3(.33,.32,.35),dusk);
   // A thinner crown lets light through between the entrained plumes.
   float crown=exp(-1.15*below)*(.48+.77*gust);
   vec3 aqua=mix(vec3(.008,.16,.124),vec3(.01,.082,.074),dusk);
   deepLight+=(bubbles*air*.49+aqua*crown)*plumeZone*transmission;
  }
  if(endless>.5){
   float window=max(freeFilm,.74*top*smoothstep(4.65,7.72,pos.y));
   float clear=window*(1.-smoothstep(.75,2.06,travel));
   if(clear>.01){
    vec3 light=throughLip(under,facet,T,B,glintSlope,vec2(dist,material.y),
                          travel,sat(entrained+breakup),deepLight);
    deepLight=mix(deepLight,light,clear);
   }
  }
  vec3 clearSea=sqrt(deepLight);
  clearSea=mix(waterBase,clearSea,smoothstep(-14.8,-7.5,dist));

  // The opening admits a band of bright sky. Rays returning into the
  // shaded tube reflect the opposite wall or the sunlit water below.
  float altitude=look.y-.15*look.x;
  float mouth=smoothstep(-.15,.16,altitude)*(1.-smoothstep(.39,.94,altitude));
  mouth*=1.-smoothstep(-.48,.32,look.x);
  vec3 inside=mix(vec3(.018,.131,.214),vec3(.046,.379,.455),smoothstep(-.62,.26,look.y));

  vec3 lightSky=mix(vec3(.92,.966,.993),vec3(.24,.471,.654),smoothstep(.018,.64,altitude));
  if(dusk>.5){
   lightSky=evening(look);
   inside*=vec3(.92,.58,.74);
  }
  float roughMap=sat(.135*jetMask+.36*entrained+.53*breakup);
  if(jetMask>.001||endless>.5){
   vec2 lightUV=vec2(.5+atan(look.x,-look.z)*.15915494,asin(sat(look.y))*.63661977);
   vec3 probe=6.*sqrt(max(vec3(0.),textureLod(skyRadiance,lightUV,1.+4.7*roughMap).rgb));
   lightSky=mix(lightSky,probe,endless>.5?.92:.61*jetMask);
   lightSky=mix(lightSky,shoreLight.rgb,.16*visibility*jetMask*(1.-roughMap)*smoothstep(.005,.17,look.y));
  }
  vec3 images=mix(inside,lightSky*mix(vec3(.62,.86,1.),vec3(.97,.87,.91),dusk),mouth);
  float vis=mix(.94,.51,hollow)+.21*top;
  // Fresnel reflectance weights radiance, before display encoding.
  float reflectance=sat(Fr*vis)*(1.-.51*roughMap);
  vec3 wallLight=mix(mix(clearSea,images,reflectance),sqrt(mix(clearSea*clearSea,images*images,reflectance)),.36);
  // A continuous highlight follows the angle to the sun.
  float sunCos=sat(dot(look,sun));
  vec3 sunGlint=vec3(1.,.965,.88)*daylightAtWater*(.27*pow(sunCos,165.)+.51*pow(sunCos,850.));
  if(dusk>.5){
   // Filter the sun lobe by the FFT slope variance. Its reflected
   // direction is measured at each facet, including the overhead tube.
   float width=.0016+.038*variance+.009*roughMap*roughMap;
   float core=width/(width+1.-sunCos);
   float halo=exp(-45.*(1.-sunCos));
   float openness=daylightAtWater*(1.-.82*hollow);
   sunGlint=openness*(vec3(2.41,1.36,.49)*core*core+vec3(.49,.239,.067)*halo)*(.45+.94*Fr);
   sunGlint*=.41/(1.+6.9*roughMap);
   wallLight+=sunGlint*max(mouth,smoothstep(-.08,.14,look.y)*.71);
  }else wallLight+=sunGlint*mouth;
  // Near the grazing horizon, filter the coastline reflection rather than
  // sampling the clear pixels below the shoreline in the mirror buffer.
  vec3 mirrorSky=mix(vec3(.126,.265,.337),lightSky,smoothstep(-.126,.39,look.y));
  vec3 reflectedCoast=max(shoreLight.rgb,vec3(.029,.148,.211));
  mirrorSky=mix(mirrorSky,reflectedCoast,.49*visibility*smoothstep(.042,.23,look.y));
  if(dusk>.5){
    vec3 dim=vec3(.094,.117,.198);
    mirrorSky=mix(dim,lightSky,smoothstep(-.097,.17,look.y));
    mirrorSky=mix(mirrorSky,min(reflectedCoast,vec3(1.28)),.54*visibility*smoothstep(.026,.28,look.y));
    mirrorSky*=vec3(.97,.916,.94)*(.73+.27*daylightAtWater)*(1.-.28*pow(sunCos,40.));
  }
  vec3 outside=sqrt(mix(waterBase*waterBase,mirrorSky*mirrorSky,sat(.006+.61*Fr)));
  outside+=sunGlint;
  vec3 colorDay=mix(outside,wallLight,faceMask);
  vec3 aeration=mix(vec3(.37,.602,.68),vec3(.91,.986,.99),foamShade);
  if(dusk>.5)aeration*=vec3(1.06,.805,.705)+vec3(.32,.221,.075)*pow(sat(dot(sun,ray)),6.);
  result=mix(colorDay,aeration,.29*entrained);
  // Occlusion from neighbouring foam banks and the sun-facing depth pyramid.
  float occluded=sat(.52*cover+.83*max(0.,.53-foamShade));
  lipFroth=aeration*(1.-.52*occluded);
  lipCover=breakup;
 }
 if(dusk>.5&&daylight<.5){
  vec3 ambientSea=result*vec3(.88,.69,.765);
  vec3 reflection=evening(refl);
  float visibilitySky=smoothstep(-.08,.13,refl.y)*(1.-.84*trench);
  result=mix(ambientSea,reflection,sat((.054+.51*envF)*visibilitySky));
  float glitterSun=.0028/(1.0028-direct);
  result+=vec3(.66,.32,.118)*glitterSun*glitterSun*visibilitySky;
 }
 vec3 beneathFoam=result;
 float swirl=.36*drift+.32*tracer+.17*cell+.15*d.a;
 // The swash mask is identically zero in deep daylight water.
 float shoreAlpha=1.;
 if(daylight<.5||depth<3.1){
 if(!useOriginal && depth<3.1 && blueWater<.5){
  // Cap is the instantaneous compression source. Foam is the decaying
  // concentration transported by the shallow water solver, including runback.
  float impact=smoothstep(.046,.79,cap);
  float returnFlow=smoothstep(.08,1.32,info.x);
  float soaking=1.-smoothstep(.075,.64,depth);
  float wash=1.-smoothstep(.035,.18,depth);
  float presence=sat(foam*1.18+.81*cap+.24*wash);
  // Two staggered transport maps. Each resets only at zero weight.
  // Work in arc length on the steep face so the pores do not streak vertically.
  vec2 sheetPos=p+vec2(.85*pos.y,0.);
  // Thin the aerated film as water accelerates down the face.
  float spill=max(impact,smoothstep(.09,.61,-smoothN.x))*smoothstep(.065,.46,depth);
  float slide=.82+.48*spill;
  vec2 A=sheetPos-slide*displacement.xy;
  vec2 B=sheetPos-slide*displacement.zw;
  vec2 twist=.18*vec2(drift-.5,tracer-.5)+.044*(b.gb-.5);
  A+=twist;
  B+=twist;
  vec2 extent=vec2(.073,.061);
  vec4 rafts=mix(texture(foamTex,A*extent),texture(foamTex,B*extent),1.-weight);
  mat2 turn=mat2(.84,.543,-.543,.84);
  vec2 ribbon=.026*(rafts.rg-vec2(.53,.23))+.013*(c.rg-.5);
  vec4 fringe=mix(texture(foamTex,turn*A*.194+ribbon),texture(foamTex,turn*B*.194+ribbon),1.-weight);
  vec4 grit=texture(foamTex,sheetPos.yx*vec2(.59,.46)+.014*fringe.r+.008*rafts.b+clock*vec2(.026,.23));
  // Keep isolated patches and dark channels behind a dense crest.
  float patchiness=.59*(drift-.5)+.34*(tracer-.5)+.20*(cell-.5);
  float folds=.57*(rafts.r-.50)+.35*(fringe.r-.50)+.12*(grit.r-.50);
  float drain=.62*rafts.g+.36*fringe.g+.14*grit.g;
  float tangle=f(vec2(.069*p.x+.085*clock,.047*p.y-.011*clock)+.054*drift);
  float stream=f(vec2(.19*(sheetPos.x+.86*clock),.41*p.y)+.043*tracer);
  float supply=.42*foam+.28*wash+.17*soaking*foam+.18*impact+.04*cap;
  supply+=impact*(.76*(tangle-.5)+.39*(stream-.5));
  supply+=soaking*(.25*(tangle-.5)+.22*(stream-.5));
  float loss=returnFlow*.18+.08*soaking;
  float fill=supply+1.26*patchiness+1.16*folds-(.49-.16*impact)*drain-loss;
  float bank=smoothstep(.36,.71,fill);
  float seam=1.-smoothstep(.024,.128,abs(fill-.384));
  float contact=smoothstep(.012,.05,depth)*(1.-smoothstep(.048,.137,depth));
  float beads=.49*fringe.a+.32*grit.a+.19*rafts.a;
  float lace=sat(1.44*beads+.28*seam+.44*rafts.a-.18);
  float scraps=smoothstep(.03,.39,fill+.21*fringe.r)*lace;
  float film=sat(bank+(1.-bank)*(.69*scraps+.32*seam));
  film*=presence*(1.-(.12+.44*(1.-bank))*grit.g);
  film=max(film,contact*(.22+.51*lace+.2*bank)*sat(foam+.25));
  float relief=.53*(rafts.b-.5)+.40*(fringe.b-.5)+.24*(grit.b-.5);
  float illumination=.49+.31*sat(dot(geo,sun))+.035*impact+.31*folds+.57*relief+.18*patchiness;
  illumination-=.23*drain+.066*(1.-bank);
  vec3 white=mix(vec3(.405,.568,.649),vec3(1.09,1.078,1.032),sat(illumination));
  white+=.076*seam+.065*(grit.a-.36);
  float offshore=smoothstep(1.67+.46*impact,3.1,depth);
  film=max(film,fftFoam*smoothstep(.41,.83,.58*fftFoam+.38*tracer+.29*cell));
  float pores=smoothstep(.19,.72,.43*fringe.r+.28*rafts.r+.33*grit.a-.38*drain);
  film*=mix(1.,.18+.59*pores,spill);
  vec3 stirred=mix(result,vec3(.29,.596,.637),sat(.17*foam+.15*impact)*(1.-soaking));
  result=mix(result,mix(stirred,white,film),1.-offshore);
  opaqueFoam=max(opaqueFoam,film*(1.-offshore));
  shoreAlpha=smoothstep(.004,.043+.018*(fringe.r-.5),depth);
 }else{
 float edge=1.-smoothstep(.012,.118+.051*drift,depth);
 float outflow=smoothstep(.15,1.73,info.x);
 float filaments=mix(f(uvB*vec2(.112,.39)+tracer*.053),f(uvA*vec2(.112,.39)+tracer*.053),weight);
 float lace=mix(swirl,.48*swirl+.52*filaments,outflow);
 float chunks=f(p*.056+vec2(.03,.028)*clock);
 float coverage=(foam*.56+cap*.32+edge*(.33+.09*sat(-info.x)))*(.46+chunks*.87);
 coverage*=.76+.46*a.r;
 float shallow=1.-smoothstep(.29,1.32,depth);
 float trail=smoothstep(.21,.76,drift*.6+filaments*.4);
 coverage+=shallow*(.24+.42*outflow)*smoothstep(.085,.41,foam)*trail;
 coverage+=.19*shallow*outflow*trail;
 coverage*=1.-.41*edge*foam;
 lace+=.22*(mix(f(uvB*2.44),f(uvA*2.44),weight)-.5);
 float grain=mix(f(uvB*3.1+.046*drift),f(uvA*3.1+.046*drift),weight);
 float vein=mix(f(uvB*1.27+.094*tracer),f(uvA*1.27+.094*tracer),weight);
 float web=1.-smoothstep(.019,.163,abs(vein-.51));
 lace+=.25*(grain-.5)+.24*(web-.42)+.13*(d.a-.5);
 float froth=smoothstep(.61,1.03,lace+coverage*.64)*sat(coverage*3.1);
 froth+=sat(coverage)*.11+edge*.072;
 fftFoam*=1.-.96*span*smoothstep(.14,1.28,pos.y);\n fftFoam*=1.-daylight*.65; froth=max(froth,smoothstep(.59,1.18,fftFoam*.75+.34*cell+.34*vein+.32*web)*fftFoam);
 vec3 white=mix(vec3(.465,.626,.707),vec3(1.,1.06,1.11),sat(.17+.51*swirl+.39*dot(N,sun)+.22*c.r));
 // Only shallow-water breaking and swash leave foam before lip contact.
 if(daylight>.5)froth*=1.-smoothstep(1.2,3.1,depth);
 else if(!useOriginal&&blueWater<.5)froth*=smoothstep(3.1,4.25,depth);
 result=mix(result,white,sat(froth));
 }
 }
 // Reject fragments outside the support of activeFoam before sampling the foam layers.
 bool onLip=breaking.w>.03&&dist> -3.88&&dist<1.32;
 if(span>.0001 && dist<6. && (daylight<.5||useOriginal||breaking.w>.435||confluence.y>0.||onLip)){
  float wave=floor((material.x-92.+6.25*clock)/78.125+.5);
  float roll=breaking.w;
  float peel=breaking.z;
  float drop=max(0.,-dist-1.3);
  float travel=drop*(.099+.023*gust);
  float life=clock-travel;
  float lane=material.y-1.3*travel+(.57+.14*drop)*(ribs.r-.5)+.27*(thread.r-.5);
  vec3 source=burstAt(lane,life,wave);
  float force=.72*source.x+.28*source.y;
  float blow=source.z;
  // Advect bubbles down the face and then spread them through the wash.
  vec2 run=vec2(lane-.46*life,dist+7.8*clock+.52*pos.y);
  vec4 shear=texture(field,run*vec2(.043,.025)+vec2(.022,-.013)*clock);
  vec2 turbulent=run+1.4*(shear.gb-.5)+.57*(ribs.gb-.5);
  vec4 whorl=texture(field,turbulent*vec2(.117,.073)+.11*shear.r);
  vec4 frothTex=texture(field,turbulent*vec2(.47,.32)+.086*whorl.gb);
  float cellBody=.39*whorl.r+.29*shear.r+.19*frothTex.r+.13*thread.r;

  float tear=.43*striae.r+.32*thread.r+.25*whorl.r;
  float lead=dist+1.12+2.59*(shear.r-.5)+.85*(tear-.5)+.62*(source.y-.5);
  float breadth=.23+force*1.44+source.y*.65+roll*(.56+1.47*blow);
  float lipMask=1.-smoothstep(.08,breadth+.12,abs(lead));
  float spray=lipMask*(.25+.57*peel+.25*roll)*(.45+.79*force+.41*blow);
  float pour=smoothstep(.23,.98,roll+.41*(force-.51)+.29*(source.y-.5)+.63*(tear-.51));
  float spread=2.1+4.75*force+3.55*source.y+1.8*blow;
  float fingers=(1.-smoothstep(1.,spread+1.4,drop))*smoothstep(-1.45,.21,-lead);
  float chute=smoothstep(.16,.74,roll+.45*(force-.5))*fingers*(.27+.69*force);
  float turbulence=1.-smoothstep(1.1,5.45+3.1*force+1.5*source.y,abs(dist+6.48+3.*(shear.r-.5)));
  float wash=pour*turbulence*(.56+.32*force+.28*source.y);
  float seam=smoothstep(.5,.99,roll)*smoothstep(-18.,-9.,dist)*(1.-smoothstep(-7.,-2.,dist));
  float collision=exp(-pow(abs((dist+1.74+1.12*(tear-.45))/1.43),2.))*smoothstep(.38,.96,roll)*(.27+.45*source.y+.21*force);
  float mass=max(spray,max(wash,chute))+.72*collision+.18*min(wash,chute)+.3*seam*source.y;
  if(daylight>.5)mass*=.35+.65*smoothstep(.42,.95,roll);
  if(useOriginal){
  float laceEdge=1.-smoothstep(.014,.107,abs(frothTex.r+.49*(whorl.r-.5)-.53));
  float detail=1.46*(cellBody-.49)+.29*(fleck.r-.5)+.34*(striae.r-.5)+.23*(tear-.46)+.105*(laceEdge-.39)+.067*(d.a-.5);
  float coverageNow=smoothstep(.17,1.0,mass+detail)*sat(4.2*mass);
  float trace=smoothstep(.48,.79,tear+.155*laceEdge)*sheet*(.08+.31*force)*(.32+.7*roll);
  float foamLight=sat(.45+.15*N.y+.83*(cellBody-.48)+.09*laceEdge+.09*source.z+.24*(whorl.r-.5)+.18*(a.r-.5));
  vec3 waterWhite=mix(vec3(.345,.548,.645),vec3(1.05,1.067,1.055),foamLight);
  float veil=mass*(.14+.28*laceEdge+.25*cellBody);
  result=mix(result,waterWhite,span*sat(.81*coverageNow+.24*veil+trace));
   }else{
  // The crest sheds short threads, which spread and coalesce in the wash.
  // Use coordinates measured along the moving water, independent of the
  // high-frequency normal map. Advect at two rates to avoid frozen grain.
  float washed=smoothstep(1.,8.,drop);
  vec2 L=vec2(material.y-1.34*clock,dist+.34*pos.y+6.25*clock);
  vec4 eddy=texture(field,L*vec2(.026,.021)+vec2(.008,-.012)*clock);
  vec4 fold=texture(field,L*vec2(.089,.067)+.051*eddy.r);
  vec2 bendUV=vec2(eddy.r-.5,fold.r-.5);
  vec2 blown=L+vec2(.43,.36)*bendUV+.042*(whorl.rr-.5);
  vec2 bedUV=vec2(blown.x,.62*blown.y+.16*fold.r);
  bedUV+=.24*(whorl.gb-.5)+.061*(frothTex.gb-.5)+.11*vec2(shear.r,tear);
  vec4 puffs=texture(foamTex,bedUV/10.45);
  vec4 clusters=texture(foamTex,mat2(.8,-.6,.6,.8)*(bedUV+.08*vec2(fold.r,eddy.r))/4.18+vec2(.013,.036)*clock);
  vec4 pores=texture(foamTex,mat2(-.28,.96,-.96,-.28)*blown/2.09+vec2(.026,-.05)*clock);
  float crestFilm=smoothstep(-3.6,-.35,dist);
  float detail=.43*(puffs.r-.56)+.32*(clusters.r-.56)+.36*(cellBody-.49)+.23*(tear-.5)+.21*(fold.r-.5);
  float drainage=smoothstep(.22,.86,.65*puffs.g+.48*clusters.g+.26*pores.g);
  float volume=mass*(.78-.30*daylight)+detail+.26*(eddy.r-.5)+.16*(striae.r-.5)-.039;
  float density=smoothstep(.16,.82,volume)*smoothstep(.095,.36,mass);
  float rim=1.-smoothstep(.055,.33,abs(volume-.405));
  float hollow=smoothstep(.18,.84,puffs.g+.53*clusters.g+.30*pores.g);
  float holes=hollow*(.92-.79*density)*(.3+.7*smoothstep(.09,.52,volume));
  float mat=density*(1.-holes);
  float web=pow(sat(.53*clusters.a+.34*pores.r+.38*tear),2.);
  float filigree=smoothstep(.36,.82,clusters.g+.38*puffs.g);
  float fringe=smoothstep(.07,.37,mass)*(1.-smoothstep(.39,.86,volume));
  float strands=fringe*(.22*web+.45*filigree*web+.18*pores.a)*(.45+.8*rim);
  float net=.45*puffs.a+.34*clusters.a+.21*pores.a;
  float alpha=sat(mat*.94+strands+.039*sat(mass)+.27*net*smoothstep(.08,.48,mass));
  alpha*=1.-.58*drainage*(1.-density);
  // Scatter in dense whitewater, open water and shadow in thinned foam.
  float granules=.53*(puffs.b-.5)+.38*(clusters.b-.5)+.23*(pores.b-.5);
  float peak=.43*(puffs.r-.56)+.36*(clusters.r-.56)+.14*(pores.r-.56);
  float fill=.44+.14*N.y+.084*crestFilm+.085*source.z-.065*washed;
  float light=fill+.58*granules+.69*peak+.39*(eddy.r-.5)+.17*(pores.a-.40)+.077*density;
  float depthLight=smoothstep(.02,1.03,light);
  vec3 frothColor=mix(vec3(.315,.529,.664),vec3(1.015,1.035,1.02),depthLight);
  frothColor+=vec3(.08,.085,.083)*web*(.34+.66*rim);
  frothColor*=1.-.126*holes;
  if(daylight>.5){
    float engulf=smoothstep(.7,.97,roll)*(1.-smoothstep(4.,10.8,abs(dist+4.)));
    float foamFront=smoothstep(.16,.74,roll)*exp(-pow(abs(dist+1.64)/1.71,2.));
    alpha*=.3+.70*smoothstep(.31,.88,roll);
    float whisker=exp(-pow(abs(dist+1.66+.27*(tear-.5))/.69,2.))*peel;
    alpha=max(alpha,whisker*(.11+.48*smoothstep(.38,.77,.51*tear+.49*shear.r))*(.23+.77*smoothstep(.0,.66,roll)));
    float voids=sat(.72*drainage+.49*max(0.,.55-eddy.r)+.44*max(0.,.55-puffs.r));
    float bands=smoothstep(.21,.81,.48*eddy.r+.23*shear.r+.29*striae.r);
    float panel=max(foamFront*(.16+.43*clusters.r+.26*net),engulf*(.32+.35*puffs.r+.27*bands+.17*net));
    alpha=max(alpha,panel)*(1.-.47*voids);
    float tipEdge=1.-smoothstep(.025,.22+.29*shear.r,abs(dist+1.68));
    float tearOut=smoothstep(.19,.68,.35*whorl.r+.38*clusters.r+.27*net);
    float bleach=1.-smoothstep(.17,.5+.56*tearOut,abs(dist+1.67+.33*(shear.r-.5)));
    alpha=max(alpha,tipEdge*peel*(.14+.42*net+.19*source.x));
    alpha=max(alpha,bleach*peel*(.09+.79*tearOut)*(.3+.7*roll));
    float plunge=exp(-pow(abs(confluence.x+.78*(whorl.r-.5))/1.14,2.))*confluence.y*(1.-smoothstep(.79,.99,roll));
    alpha=max(alpha,plunge*(.39+.71*tearOut));
    alpha*=1.-.52*smoothstep(5.,12.,drop)*(1.-.52*bands);
    frothColor=mix(frothColor,vec3(.84,.91,.935)+.20*(puffs.r-.5)+.17*granules,engulf*.76); frothColor*=mix(vec3(.48,.59,.70),vec3(1.,.997,.981),sat(.19+.53*N.y+.57*roll));
    frothColor+=vec3(.136,.119,.095)*bleach*roll;
  }
  vec3 filmBase=mix(result,vec3(.18,.51,.57),.27*sat(mass)*(1.-alpha));
  if(daylight>.5){
    // The falling water and the surface use identical world-space foam.
    vec2 joinUV=vec2(pos.z-.59*clock,pos.x+6.25*clock);
    float brokenLine=f(joinUV*vec2(.051,.085));
    vec4 frothSheet=texture(foamTex,joinUV*vec2(.142,.115)+.07*brokenLine);
    vec4 flecks=texture(foamTex,joinUV.yx*vec2(.291,.334)+.056*frothSheet.r);
    float floorZone=1.-smoothstep(-12.84,-7.64,dist);
    float wet=confluence.y;
    alpha*=mix(1.,wet,floorZone);
    float splashDist=confluence.x+.96*(brokenLine-.5)+.68*(frothSheet.r-.5);
    float merging=wet*(1.-smoothstep(.22,.62+.79*wet,abs(splashDist-.09)));
    merging*=1.-smoothstep(.31,1.75,pos.y);
    float stirred=smoothstep(.54,.9,roll)*(1.-smoothstep(1.1,4.4,pos.y));
    float whiteCap=merging*sat(.55+.42*stirred+.29*brokenLine)*(1.-.25*smoothstep(.84,1.,roll));
    float scum=smoothstep(.69,.93,roll)*(1.-smoothstep(.63,4.13,abs(splashDist+1.22)));
    whiteCap=max(whiteCap,scum*(.39+.42*frothSheet.r+.27*flecks.a));
    float spentSheet=smoothstep(.74,.88,roll)*(1.-smoothstep(.92,1.,roll));
    float contactFoam=spentSheet*(1.-smoothstep(-.22,.76+.64*brokenLine,pos.y))*(1.-smoothstep(1.,3.64,abs(splashDist+1.24)));
    whiteCap=max(whiteCap,contactFoam*(.65+.31*flecks.r));
    float laceTip=(1.-smoothstep(.08,.52,abs(dist+1.68)))*smoothstep(.2,.46,roll)*(1.-smoothstep(.78,.96,roll));
    // Pull narrow aerated ribbons off the edge of the falling lip.
    // Both faces meet at dist = -1.68, so their rim coordinates agree.
    float lipRun=abs(dist+1.68);
    vec2 strip=vec2(pos.z-.46*clock,pos.y+7.7*clock+.38*pos.x);
    float braid=f(strip*vec2(.12,.034));
    vec2 dragged=strip+vec2(.36,.57)*(braid-.5);
    float fray=f(dragged*vec2(.67,.087)+.026*swirl);
    vec4 bubbles=texture(foamTex,dragged*vec2(.32,.081)+.014*fray);
    float fringe=smoothstep(.14,.45,roll)*(1.-smoothstep(.78,.96,roll));
    float ribbon=fringe*(1.-smoothstep(.012,.04+.29*braid*braid+.09*fray,lipRun));
    float thread=smoothstep(.27,.8,.35*braid+.43*fray+.22*bubbles.r);
    float aeratedRim=ribbon*(.23+.74*thread)*(1.-.55*bubbles.g);
    alpha=max(alpha,max(laceTip*(.14+.29*flecks.a+.25*frothSheet.r),aeratedRim));
    frothColor=mix(frothColor,vec3(.78,.90,.93)+.22*(bubbles.b-.5),ribbon);
    float frothEdge=.36*frothSheet.a+.35*flecks.a+.29*frothSheet.r;
    float fizz=sat(.59+.64*frothEdge+.49*(brokenLine-.45)-.28*flecks.g);
    float wetCurtain=smoothstep(-1.84,-1.56,dist)*(1.-smoothstep(-1.26,.19,dist));
    float featheredBase=1.-smoothstep(-.69,.98+.64*brokenLine,pos.y);
    float residue=wetCurtain*wet*featheredBase;
    float lipHit=smoothstep(.465,.59,roll)*(1.-smoothstep(.76,.96,roll));
    float spume=lipHit*(1.-smoothstep(.37,1.63,abs(splashDist+.23)))*
       (1.-smoothstep(-.48,.64+.42*frothEdge,pos.y));
    whiteCap=max(whiteCap,spume*(.54+.36*flecks.b+.45*frothSheet.r));
    alpha=max(alpha,max(whiteCap,residue)*fizz);
    vec2 aeratedUV=vec2(pos.z-1.2*clock+.3*pos.y,pos.y+.6*pos.x+3.44*clock);
    vec4 aerated=texture(foamTex,aeratedUV*vec2(.237,.319)+.024*brokenLine);
    float outerMist=smoothstep(.35,.83,roll)*(1.-smoothstep(1.1,2.51,abs(dist+1.54)));
    frothColor+=outerMist*(.24*(aerated.r-.5)+.21*(aerated.b-.5));
    alpha=max(alpha,outerMist*(.15+.22*aerated.a+.25*brokenLine));
    vec3 pool=mix(vec3(.38,.59,.68),vec3(.99,1.03,1.04),sat(.18+.58*frothSheet.b+.39*flecks.b+.36*(brokenLine-.5)));
    frothColor=mix(frothColor,pool,max(whiteCap,residue));
  }
  if(daylight>.5)filmBase=mix(result,filmBase,max(confluence.y,smoothstep(-10.,-6.8,dist)));
  if(daylight>.5 && roll>.42){
    // Backtrack the agitated layer relative to the front. In the first
    // moments it moves with the lip, then it separates from the bore.
    float elapsed=max(0.,sinceHit);
    float offset=mix(confluence.x,boreDistance,smoothstep(.06,.62,elapsed));
    float timeInWake=min(elapsed,max(0.,offset)*.29);
    float drained=1.-exp(-.65*timeInWake);
    float spread=smoothstep(.08,1.47,elapsed);
    float merged=smoothstep(.22,.793,elapsed);
    vec2 uv=vec2(pos.z-.54*clock,pos.x+3.07*clock);
    uv.y+=.94*(1.-exp(-2.9*elapsed));
    vec4 swellFlow=texture(field,uv*vec2(.019,.028)+vec2(.006,-.011)*clock);
    vec4 longFlow=texture(field,uv.yx*vec2(.057,.034)+.038*swellFlow.r);
    vec2 flow=vec2(longFlow.r,swellFlow.r)-.5;
    vec2 q=uv+vec2(1.48,2.43)*flow;
    vec4 curl=texture(field,mat2(.91,.414,-.414,.91)*q*vec2(.085,.065)+vec2(.009,.028)*clock);
    vec4 surge=texture(field,q.yx*vec2(.175,.156)+.063*curl.r-.013*clock);
    q+=vec2(.53,.72)*(vec2(surge.r,curl.r)-.5);
    // Large folds and millimetre-scale foam are carried separately so
    // a stretching fold does not magnify its individual bubbles.
    vec4 folds=texture(foamTex,q*vec2(.034,.024)+.006*surge.gb);
    vec4 tufts=texture(foamTex,mat2(.79,-.613,.613,.79)*q*vec2(.099,.082)+.006*folds.r);
    vec4 fizz=texture(foamTex,uv.yx*vec2(.267,.344)+.018*curl.r+vec2(.024,-.019)*clock);
    float irregular=(3.2*flow.y+1.38*(curl.r-.5)+.51*(surge.r-.5)+.31*(tufts.r-.5));
    float line=offset+irregular*mix(.22,1.,spread);
    float scale=clamp(1.+.93*flow.x+.47*(curl.r-.5),.61,1.47);
    float front=exp(-pow(abs(line-1.42)/((.56+1.89*spread)*scale),2.));
    float head=smoothstep(-2.45*spread-.51,.56,line);
    float tail=max(0.,line-1.35);
    float reservoir=head*exp(-tail*(.074+.079*drained)/scale);
    float envelope=smoothstep(-3.96,-.82,line)*(1.-smoothstep(9.,15.5,line));
    float crest=.5+.5*sat(.5+1.53*flow.y+1.11*(curl.r-.5));
    float aeration=sat(.88*reservoir+front*crest);
    // Coalescence produces thick islands separated by narrow dark
    // channels. Draining film remains around the open seawater.
    float body=.45*(longFlow.r-.5)+.4*(curl.r-.5)+.23*(surge.r-.5);
    float grain=.45*(folds.r-.52)+.30*(tufts.r-.51)+.13*(fizz.r-.5);
    float voids=.64*folds.g+.37*tufts.g+.21*fizz.g;
    float density=.913*reservoir+.31*front+1.18*body+grain-(.465+.38*drained)*voids;
    density+=.14*front*(surge.r-.5)-.097*drained;
    float bank=smoothstep(.32,.647,density);
    float rim=1.-smoothstep(.015,.131,abs(density-.366));
    float net=abs(.64*curl.r+.36*surge.r+.21*grain-.507);
    float brokenFilm=1.-smoothstep(.006,.069,net);
    float film=smoothstep(-.02,.41,density)*(.19+.34*tufts.a+.26*fizz.a);
    float residual=smoothstep(.12,.44,drained+.38*surge.r);
    float strands=brokenFilm*(.14+.52*folds.a+.29*tufts.r);
    float lacing=smoothstep(.41,.79,.51*tufts.r+.31*folds.a+.41*fizz.a);
    float leftover=residual*(strands+.47*lacing*smoothstep(.07,.27,density))*
        smoothstep(.15,.63, .54*longFlow.r+.46*fizz.r);
    float opacity=sat(bank+(1.-bank)*(film+.37*rim+leftover)+.08*front);
    opacity*=envelope*(1.-(.49-.33*bank)*fizz.g);
    // Water below the froth is still visible between strands. Give
    // piled foam warm sunlit ridges and cool, occluded hollows.
    float relief=.49*(folds.b-.5)+.30*(tufts.b-.5)+.17*(fizz.b-.5);
    float diffuse=sat(.32+.58*dot(geo,sun)+.55*relief+.25*body);
    float scatter=sat(.22+.341*bank+.312*diffuse+.074*front+.29*body+.29*grain-.24*voids);
    vec3 whitewater=mix(vec3(.22,.429,.535),vec3(1.045,1.062,1.051),scatter);
    whitewater+=vec3(.214,.197,.177)*relief+.052*vec3(1.,.97,.89)*rim;
    vec3 subsurface=mix(result,vec3(.113,.463,.52),sat(.69*aeration+.1*head)*envelope);
    // Immediately at contact keep a narrow churned seam on both surfaces.
    float crush=confluence.y*(1.-smoothstep(.02,.68,elapsed))*
      (1.-smoothstep(.18,1.45,abs(line)))*(1.-smoothstep(-.26,1.34,pos.y));
    // The impact skirt and the receiving face use the same aerated
    // water at the foot of the sheet, even while mesh coordinates fold.
    float contactZone=confluence.y*(1.-smoothstep(.26,.68,elapsed));
    float runup=confluence.x-.53*max(0.,pos.y+1.)-.51;
    float lipBand=1.-smoothstep(.98,1.84+.65*surge.r,abs(runup+.39*flow.y));
    float floorBand=1.-smoothstep(-.42,.62+.94*body,pos.y);
    float turbulence=smoothstep(.08,.74,contactZone)*lipBand*floorBand;
    float contact=turbulence*(1.-smoothstep(.84,1.47,abs(runup)));
    float milky=max(crush,turbulence)*sat(.91+.47*grain+.19*body-.32*voids);
    vec3 splash=mix(vec3(.57,.714,.77),vec3(1.03,1.063,1.042),sat(.56+.79*relief+.46*grain-.34*voids));
    whitewater=mix(whitewater,splash,turbulence);
    frothColor=mix(frothColor,whitewater,milky);
    alpha=max(alpha,milky);
    filmBase=mix(filmBase,subsurface,merged);
    alpha=mix(alpha,opacity,merged);
    frothColor=mix(frothColor,whitewater,merged);
    // Oblique projection spans both the vertical sheet and horizontal wash.
    vec2 seamUV=vec2(pos.z-.54*clock,pos.x+1.13*pos.y+4.73*clock);
    float agitation=f(seamUV*vec2(.22,.197)+.06*flow);
    seamUV+=.22*vec2(agitation-.5,f(seamUV.yx*.338)-.5);
    vec4 seamCells=texture(foamTex,seamUV*vec2(.104,.122)+.013*agitation);
    vec4 seamFine=texture(foamTex,mat2(.74,.673,-.673,.74)*seamUV*.35+.013*seamCells.r);
    float seamLight=sat(.47+.32*(seamCells.r-.5)+.38*(seamCells.b-.5)
                    +.27*(seamFine.b-.5)+.46*(agitation-.5)-.24*seamCells.g);
    vec3 joint=mix(vec3(.367,.55,.641),vec3(1.04,1.057,1.061),seamLight);
    contact*=1.-smoothstep(-.53,.73+.68*(agitation-.5),pos.y);
    // Use submerged distance after touchdown, so the top and bottom
    // of the old sheet read the same billows even during the collapse.
    float bankMix=smoothstep(.09,.63,elapsed)*(1.-smoothstep(5.1,12.2,line))*smoothstep(-2.4,.34,line);
    vec2 wash=bankCoords(pos.xz,clock);
    vec2 mound=bankProfile(wash);
    vec2 skinUV=wash+vec2(.12,.82)*pos.y+.21*(mound-.5);
    vec4 ridges=texture(foamTex,skinUV*.167+.026*agitation,.55);
    vec4 micro=texture(foamTex,rot*skinUV*.55+.021*ridges.r+.034*clock,.67);
    float banks=sat(.52+.38*(ridges.b-.5)+.29*(micro.b-.5)+.34*body-.21*ridges.g+.13*(surge.r-.5));
    float pockets=smoothstep(.26,.71,.7*ridges.g+.3*micro.g-body);
    // The same rolling crests determine where whitewater collects
    // and where the underlying current cuts channels through the wake.
    float convex=mound.x-.5+.52*(mound.y-.5);
    float foldsLight=.57*(ridges.b-.5)+.33*(micro.b-.5)+.18*(seamFine.b-.5);
    float drain=smoothstep(.32,2.6,elapsed);
    float roller=smoothstep(-1.91,.42,line)*(1.-smoothstep(1.5,6.4,line));
    float thickness=.62+.22*convex+.53*body+.42*grain+.14*roller
                   -.22*pockets-.20*drain+.38*foldsLight;
    float clots=smoothstep(.26,.78,thickness);
    float lace=sat(.47*micro.a+.43*ridges.a+.26*tufts.a);
    float wetFilm=.21+.64*clots+.34*lace*(1.-clots);
    float churn=sat(bankMix*1.14);
    vec3 milk=mix(vec3(.19,.36,.46),vec3(.96,1.,1.),sat(.13+.55*clots+.26*banks+foldsLight));
    frothColor=mix(frothColor,milk,.65*churn);
    alpha=mix(alpha,wetFilm,churn);
    filmBase=mix(filmBase,mix(result,vec3(.085,.287,.355),.32),churn);

    // Steer the highlights around the turbulent rolls. Flowing foam
    // collects light on the sun-facing rim and scatters it in the core.
    float activeBank=bankLife(elapsed,boreDistance+.51*(mound.y-.5));
    float contactAge=smoothstep(.012,.21,elapsed);
    float washUp=contactAge*(1.-smoothstep(.15,.73,elapsed))*
      (1.-smoothstep(.28,2.06,abs(runup)))*(1.-smoothstep(.52,2.45,pos.y));
    float pile=max(activeBank,washUp)*(1.-smoothstep(1.06,3.21,pos.y)*(1.-smoothstep(.16,.62,elapsed)));
    if(pile>.001){
      vec2 slopes=textureLod(field,skinUV*.124+.048*surge.r,2.05).gb-.5;
      vec2 ahead=bankProfile(wash+sun.zx*.48);
      float occlusion=sat(1.14*(ahead.x-mound.x)+.47*foamShadow+.11*pockets);
      float fleck=.35*(ridges.b-.5)+.18*(micro.b-.5)+.16*(seamFine.b-.5);
      vec3 crestN=normalize(smoothN+vec3(slopes.y,.24,slopes.x)*.54);
      float wrap=sat(.36+.66*dot(crestN,sun)+.45*(mound.x-ahead.x));
      float frothLight=sat(.29+.092*mound.x+.24*wrap-.19*occlusion
                          +.09*clots+.85*fleck+.072*convex+.19*roller);
      vec3 rollColor=mix(vec3(.193,.366,.452),vec3(1.08,1.044,.968),frothLight);
      float lightEdge=smoothstep(.24,.70,wrap)*sat(.31+convex+fleck)*(1.-occlusion);
      rollColor+=dusk*vec3(.30,.101,.026)*lightEdge;
      rollColor+=vec3(.21,.184,.137)*pow(sat(dot(ray,sun)),6.)*wrap*(1.-occlusion);
      float broken=sat(wetFilm+.19*front*(1.-drain)+.09*washUp);
      frothColor=mix(frothColor,rollColor,.89*pile);
      alpha=mix(alpha,broken,pile);
      vec3 churned=mix(result,vec3(.085,.397,.443)+.072*frothLight,.52);
      filmBase=mix(filmBase,churned,pile);
    }
    frothColor=mix(frothColor,joint,contact);
    alpha=mix(alpha,1.,contact);
    opaqueFoam=max(opaqueFoam,alpha*span*smoothstep(.04,.54,elapsed));
  }
  float activeFoam=span;
  if(daylight>.5){
    float rimFlow=smoothstep(-3.88,-2.2,dist)*(1.-smoothstep(-.32,1.32,dist));
    activeFoam*=max(rimFlow*smoothstep(.03,.31,roll),max(smoothstep(.435,.565,roll),confluence.y*(1.-smoothstep(.23,1.66,abs(confluence.x)))));
  }
  result=mix(result,mix(filmBase,frothColor,alpha),activeFoam);
 }
 }
 if(depth<(useOriginal?.009+.012*tracer:.004))discard;
 if(dusk>.5){
  float rimLight=pow(sat(dot(sun,ray)),6.);
  float diffuse=sat(.21+.72*dot(geo,sun)+.18*geo.y);
  float side=smoothstep(.7,5.,pos.y);
  vec3 lighting=mix(vec3(.557,.52,.629),vec3(1.077,.758,.576),diffuse);
  lighting+=vec3(.49,.282,.078)*rimLight*(.32+.68*side);
  // Dense foam also blocks specular glare coming from below it.
  vec3 added=max(result-beneathFoam,vec3(0.));
  vec3 sunsetTint=mix(lighting,vec3(.77,.714,.778)+vec3(.46,.24,.092)*rimLight+.17*diffuse,.76);
  result=mix(result+added*(lighting-1.),result*sunsetTint,opaqueFoam);
 }
 if(lipClip<0.)discard;
 result=mix(result,lipFroth,lipCover);
 // A narrow lobe on the moving capillary slopes. Filter the solar
 // disk over a pixel's angular footprint to avoid single-pixel flashes.
 // The FFT path does not populate the fallback ripples texture.
 vec2 capSlope=fftOn>.5 ? facets.gb-.5 : shimmer.gb;
 vec2 slopeRipple=.088*(crosswind.gb-.5)+.074*(scud.gb-.5)+.058*capSlope;
 vec3 microN=normalize(sparkleN+vec3(slopeRipple.x,0.,slopeRipple.y));
 vec3 miss=reflect(ray,microN)-sun;
 float extent2=dot(miss,miss);
 vec3 dx=dFdx(miss),dy=dFdy(miss);
 float disk=.00038+.00043*dusk;
 float blur=disk+min(.016,.092*(dot(dx,dx)+dot(dy,dy)));
 float pinpoint=disk/blur*exp(-extent2/blur);
 float glimmer=.16*exp(-extent2/(.0034+blur));
 float clean=(1.-sat(opaqueFoam+.89*lipCover))*(1.-.93*foamShadow);
 clean*=smoothstep(.016,.23,depth)*smoothstep(-.02,.098,dot(microN,sun));
 vec3 solar=mix(vec3(1.77,1.83,1.86),vec3(2.48,1.67,.87),dusk);
 result+=solar*clean*(.54*pinpoint+.58*glimmer)*(endless>.5&&dusk<.5?vec3(.44,.308,.168):vec3(1.));
 // A small capillary facet must reflect the solar disk toward the eye.
 // Retain the peaks before film compression, only on visible open water.
 vec3 delta=reflect(ray,normalize(microN+vec3(.17*capSlope.x,0.,.17*capSlope.y)))-sun;
 float glint=exp(-dot(delta,delta)/.0046);
 float glintPower=clean*shoreAlpha*smoothstep(.36,.88,microN.y)
    * (1.-smoothstep(70.,182.,length(pos-eye)))*glint;

 result=fog(result,length(pos-eye),ray);
 vec3 horizon=mix(vec3(.73,.843,.859),vec3(.65,.542,.39)+vec3(.33,.229,.142)*pow(sat(dot(sun,ray)),18.),deepSea);
 if(endless>.5&&dusk<.5){
  float glow=pow(sat(dot(ray,sun)),8.);
  vec3 glints=max(result-.32,vec3(0.));
  result-=glints*vec3(.05,.17,.28);
  result*=vec3(1.025,.949,.942);
  result+=vec3(.056,.021,.009)*glow;
  horizon=mix(vec3(.554,.58,.663),vec3(.941,.658,.46),glow);
 }
 float farFog=smoothstep(163.,487.,length(pos-eye));
 vec3 sunHaze=vec3(.405,.384,.342)+vec3(.404,.312,.194)*pow(sat(dot(sun,ray)),14.);
 vec3 farColor=mix(horizon,sunHaze,deepSea);
 if(dusk>.5)farColor=vec3(.644,.409,.395)+vec3(.38,.174,.029)*pow(sat(dot(ray,sun)),6.);
 result=mix(result,farColor,farFog);

 color=vec4(film(result),shoreAlpha);
 // Estimate local transport in m/s from the shallow solver, the
 // advancing crest, and the flight time on the underside of the lip.
 float jetTravel=daylight*smoothstep(.04,.32,breaking.w)*(1.-smoothstep(.49,.79,breaking.w));
 jetTravel*=smoothstep(-3.65,-1.68,dist)*(1.-smoothstep(-1.68,0.,dist));
 float alongWave=span*max(.3,smoothstep(.03,.87,breaking.w));
 vec3 velocity=vec3(info.x,0.,info.y);
 velocity=mix(velocity,vec3(-5.9-7.62*jetTravel,-25.7*breaking.w*jetTravel,.39),alongWave);
 vec3 offsetEye=pos-eye;
 float zEye=max(.24,dot(offsetEye,forward));
 velocity-=offsetEye*dot(velocity,forward)/zEye;
 vec2 speed=vec2(dot(velocity,right),dot(velocity,up))*(viewport.y/(2.*lens*zEye));
 currentUV=vec4((128.+clamp(speed*.015,-126.,126.))/255.,glintPower,1.);
}`);

// ── Wind-blown spray ──
const sprayGL=`
uniform vec2 viewport;
float pixelWidth(float z){return 2.*lens*max(.08,z)/viewport.y;}
float beadSize(float radius,float pixel){
 return clamp(radius,.69*pixel,1.48*pixel);
}
float beadFade(float radius,float size,float z){
 return smoothstep(.66,2.28,z)*min(1.,radius/size);
}
`;
const spindrift=program('바람과 쇄파',sprayGL+tidesGL+reefGL+windGL+breakingGL+`
uniform vec3 eyeSpeed;
out vec2 uv,offset;
out float alpha,light,soft;
out float backlight;
out float cloudKind;
// Integer hashing keeps neighbouring emitters independent even at high counts.
uint bits(uint v){
 v^=v>>16u;v*=2246822519u;v^=v>>13u;v*=3266489917u;
 return v^(v>>16u);
}
float randf(uint i){return float(bits(i)>>8u)/16777216.;}
void main(){
 uint id=uint(gl_InstanceID);
 uint r=bits(id+13u);
 bool blast=id>=184000u;bool spray=id<64000u;
 bool spill=id>=64000u&&id<99000u;
 cloudKind=0.;
 bool mist=blast||randf(r+3u)<(spill?.39:(spray?.38:.65));
 // Short, coherent packets of beads torn from the same fragment.
 bool family=daylight>.5&&!blast&&id%32u<20u;
 uint parent=family?bits(id/32u+749u):r;
 float seed=randf(parent+7u);
 float bead=pow(randf(r+211u),2.8);
 float duration=mix(.58,1.19,seed)*(spill?.5:(mist?1.28:1.));
 if(blast)duration=mix(.38,1.04,seed);
 bool breakingJet=daylight>.5&&(spray||blast||spill);
 // Reuse a portion of the returning spray for short-lived dense clumps.
 bool clump=breakingJet&&spray&&randf(r+31u)<.29;
 if(breakingJet){
  mist=randf(r+3u)<(spill?.32:(blast?.88:.36));
  duration=spill?mix(.089,.246,seed):mix(.29,.91,seed);
  if(clump){mist=true;duration=mix(.16,.38,seed);}
 }
 float cycle=(clock-(family?.045*randf(r+14u):0.))/duration+randf(parent+21u);
 float age=fract(cycle),a=duration*age;
 float t=clock-a;
 uint c=bits(r+uint(floor(cycle))*57885161u);
 uint bunch=bits(parent+uint(floor(cycle))*57885161u);
 float z=-106.+161.*randf(bunch)+(family?.25*(randf(c)-.5):0.);
 if(endless>.5)z+=floor((eye.z+25.)/32.+.5)*32.;
 float group=floor(((endless>.5?eye.x:66.)-92.+6.25*t)/period+.5);
 float C=waveline(z,t,group);
 vec3 pulse=burstAt(z,t,group);
 float burst=pulse.x,jet=pulse.z;
 float d=spill?(-2.02+.72*randf(c+1u)):(-.89+1.38*randf(c+1u));
 bool capJet=daylight>.5&&!spray&&!spill&&!blast;
 if(capJet)d=mix(d,-1.675+1.14*pow(randf(c+23u),2.),step(.27,randf(c+12u)));
 if(family&&capJet)d=-1.69+.32*randf(bunch+21u)+.08*randf(c+55u);
 if(blast)d=-1.67-.52*randf(c+21u)-5.58*pow(randf(c+32u),1.24);
 // Both falling clumps and returning spray inherit the same surface.
 if(breakingJet){
  float line=randf(bunch+18u);
  d=spill?-1.68+(randf(c+17u)<.40?-1.:1.)*(.004+.071*randf(c+4u)):mix(-10.7,-.32,line)+.47*(randf(c+24u)-.5);
  if(spray&&line>.64)d=-1.68-.22*randf(c+4u);
  if(clump)d=-1.68+mix(-2.35,1.18,line)+.35*(randf(c+24u)-.5);
 }
 vec4 ev;
 vec2 shift=roller(C+d,z,C,t,group,ev);
 float impact=ev.w;
 if(breakingJet){
  gl_Position=vec4(2.,2.,2.,1.);
  float since=sectionTime;
  float wet=smoothstep(-.026,.13,since);
  float energy=ev.y*smoothstep(20.,39.,C)*(1.-smoothstep(78.,94.,C));
  if(spill)energy*=smoothstep(.048,.19,impact)*(1.-smoothstep(.465,.525,impact));
  else {
   energy*=wet*(1.-smoothstep(1.44,3.66,since));
   float dx=d+shift.x-sectionBow;
   energy*=smoothstep(-3.2,-.94,dx)*(1.-smoothstep(4.,10.,dx));
   if(clump)energy*=1.-smoothstep(.86,2.14,since);
  }
  if(energy<.015)return;
  vec2 split=lipBreak(z,t);
  float power=spill?(.16+.56*split.x+.58*split.x*split.x):(.29+.76*burst+.43*jet);
  float kick=randf(bunch+17u);
  float toss=.71*kick+.29*randf(c+11u);
  float side=randf(c+16u)-.5;
  float outward=randf(c+6u);
  float rootX=C+d+shift.x;
  vec2 src=vec2(mix(C+d,rootX,smoothstep(.32,.79,impact)),z);
  float nearZone=0.;
  vec3 riding=vec3(0.);
  float atten=1.-.62*smoothstep(1.,5.,shift.y);
  if(fftOn>.5){
   vec3 broad=textureLod(displacements,vec3(src/220.+.5/256.,0.),0.).xyz-.5;
   vec3 tips=textureLod(displacements,vec3(src/41.+.5/256.,1.),0.).xyz-.5;
   riding=4.2*broad*(1.-nearZone)*mix(1.-.52*bell((d+.45)/4.35),1.,smoothstep(.32,.79,impact))+1.55*tips*atten;
  }else riding.x=(swellAt(src,t).x+.76*shortWaves(src,t).x)*(1.-nearZone)+windSample(src).x*atten;
  riding.x+=nearZone*textureLod(shoals,chart(src),0.).w;
  vec3 q=vec3(rootX,shift.y,z)+riding.yxz;
  if(!spill){
    // The high part of the curtain is still falling. The spray
    // rebounds from the pool, not from an invisible point above it.
    float airborne=smoothstep(.64,3.5,shift.y)*(1.-smoothstep(.28,.87,since));
    energy*=1.-airborne*(clump?1.:.74);
    if(energy<.015)return;
    q.y+=ev.y*bankLift(q.xz,t,since,d+shift.x-sectionBow);
  }
  // Reuse the impact mist after touchdown. Its source is the upper
  // face of the bore, with faster water overtaking the thinning toe.
  float overtopping=blast?smoothstep(.27,.88,since):0.;
  float gustMask=0.;
  if(overtopping>0.){
    // Peak activity travels down the line and breaks into gaps as
    // the roller loses energy. Avoid a constant band of suspended mist.
    float edge=d+shift.x-sectionBow;
    vec2 wavelet=bankProfile(bankCoords(q.xz,t));
    gustMask=smoothstep(.32,.75,.57*wavelet.x+.28*wavelet.y+.15*jet);
    gustMask*=1.-smoothstep(1.04,3.,since);
    gustMask*=1.-smoothstep(4.,8.,edge);
  }
  float fresh=1.-smoothstep(.16,.85,since);
  vec3 velocity=vec3(-6.25-3.8*outward,(1.53+4.74*toss)*(.64+.61*fresh)*power,side*4.7);
  vec3 wind=vec3(-5.7,1.82,2.3);
  float drag=mist?2.72:.66;
  if(spill){
    velocity=vec3(-13.38-3.67*outward,1.33-25.7*impact-4.03*toss,side*3.31);
    wind=vec3(-10.4,-3.,1.);
    drag=mist?1.62:.43;
    q.y-=.025+.08*side;
  }else{
    q.y+=.045;
    float jetPower=sat(.52*power+.57*kick);
    if(clump){
      velocity=vec3(-6.15-2.36*outward,(.94+1.81*toss)*(.51+.61*fresh)*jetPower,side*3.28);
      velocity.y-=smoothstep(.56,2.94,shift.y)*(1.-smoothstep(.27,.79,since))*4.8;
      drag=1.17;
    }else if(mist){
      velocity.y*=.69;
      wind.y=1.36;
    }else{
      velocity.x-=1.17*toss;
      velocity.y*=.71+.48*jetPower;
      velocity.z+=side*2.04;
    }
  }
  if(overtopping>0.){
    float current=.58*burst+.42*jet;
    vec3 ejection=vec3(-6.83-3.8*outward,1.06+(.83+.57*current+1.79*gustMask)*toss,3.6*side);
    velocity=mix(velocity,ejection,overtopping);
    wind=mix(wind,vec3(-5.4,.82,1.74),overtopping);
    drag=mix(drag,3.26,overtopping);
  }
  vec3 terminal=wind-vec3(0.,9.81/drag,0.);
  vec3 vel=terminal+(velocity-terminal)*exp(-drag*a);
  q+=terminal*a+(velocity-vel)/drag;
  float rangeM=length(q-eye);
  if(dot(q-eye,forward)<.17||rangeM>65.)return;
  float fade=smoothstep(0.,.091,age)*(1.-smoothstep(.26,1.,age))*smoothstep(.39,2.37,rangeM)*(1.-smoothstep(32.,65.,rangeM));
  fade*=energy*min(1.3,power);
  if(spill)fade*=1.-smoothstep(.54,.71,impact+.4*a);
  float radius=mist?mix(.038,.148,seed)*(.74+age):mix(.003,.014,bead);
  if(spill)radius*=mist?.86:1.38;
  if(!spill)radius*=mist?(blast?1.88:1.32):1.63;
  if(clump)radius=mix(.06,.19,seed)*(.72+.54*age+.28*toss);
  // Finer than the wave, but still visible as a continuous veil
  // from shore. Limit the enlarged footprint to distant spray.
  float veil=overtopping*smoothstep(4.,18.,rangeM)*(mist?1.:0.);
  radius=mix(radius,(.094+.211*seed)*(.76+1.22*age),veil);
  float depthZ=dot(q-eye,forward);
  float pixel=pixelWidth(depthZ);
  float size=mist?max(pixel*.68,radius):beadSize(.53*radius,pixel);
  alpha=fade*(mist?(spill?.195:(clump?.56:.126)):.73)*(mist?radius/size:beadFade(.53*radius,size,depthZ));
  alpha*=1.-.86*smoothstep(12.,41.,rangeM);
  alpha+=veil*energy*(.006+.153*gustMask)*(.43+.62*power)*smoothstep(.0,.17,age)*(1.-smoothstep(.26,.96,age))
         *(1.-smoothstep(37.,60.,rangeM));
  if(alpha<.004)return;
  uv=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  offset=vec2(randf(bunch+4u),randf(c+9u))+.064*age;
  vec3 v=vel-eyeSpeed;
  v-=(q-eye)*dot(v,forward)/max(.48,dot(q-eye,forward));
  vec2 screenV=vec2(dot(v,right),dot(v,up));
  vec2 axis=normalize(screenV+vec2(.0001));
  float stretch=mist?(clump?1.28+.48*toss:1.14+.46*toss):min(3.8,1.+.0021*length(screenV)/size);
  if(!mist)stretch=min(stretch,3.7*pixel/size);
  vec2 quad=axis*uv.y*stretch+vec2(-axis.y,axis.x)*uv.x;
  soft=mist?1.:0.;
  light=sat(.46+.37*toss+.24*age);
  light=mix(light,.11+.33*toss+.29*age+.24*gustMask,veil);
  cloudKind=spill?1.:(clump?3.:2.);
  if(clump){
    light=sat(.16+.42*toss+.46*age);
    offset=vec2(randf(bunch+4u),randf(c+9u))+.18*age;
  }
  backlight=pow(sat(dot(normalize(q-eye),sun)),8.);
  gl_Position=VP*vec4(q+size*(right*quad.x+up*quad.y),1.);
  return;
 }
 float force=(.28+.86*ev.z)*(.21+.54*burst+1.09*jet)+.09*burst;
 if(spill)force=smoothstep(.1,.73,impact)*(.19+.66*burst+.74*jet);
 if(blast){
  force=smoothstep(.32,.87,impact)*(.24+1.42*burst+.81*jet);
 }
 if(spray){
  vec4 tmp;
  float lipD=-1.68;
  vec2 lip=roller(C+lipD,z,C,t,group,tmp);
  vec2 below=roller(C+lipD+lip.x,z,C,t,group,tmp);
  float touch=1.-smoothstep(-.15,1.42,lip.y-below.y);
  float bore=smoothstep(.52,.92,impact);
  float contact=max(touch*smoothstep(.36,.88,impact),bore);
  force=contact*(.21+.89*burst+1.16*jet);
  d=mix(lipD+lip.x,-5.63-5.26*randf(c+4u),bore);
  shift=roller(C+d,z,C,t,group,tmp);
 }
 if(capJet)force*=(1.-smoothstep(.17,.54,impact))*smoothstep(2.2,5.5,shift.y);
 float energy=force*ev.y*smoothstep(26.9,35.,C)*(1.-smoothstep(95.,103.,C));
 gl_Position=vec4(2.,2.,2.,1.);
 if(energy<.018||randf(c+13u)>min(1.,.17+1.5*energy))return;
 vec2 base=vec2(C+d,z);
 float h=0.;
 vec2 offsetXZ=vec2(0.);
 if(fftOn>.5){
  vec3 lo=textureLod(displacements,vec3(base/220.+.5/256.,0.),0.).rgb;
  vec3 mid=textureLod(displacements,vec3(base/41.+.5/256.,1.),0.).rgb;
  vec3 v=(lo-.5)*4.2*(1.-.52*ev.y*bell((d+.45)/4.35))+(mid-.5)*1.55*(1.-.62*smoothstep(1.,5.,shift.y));
  h=v.x;
  offsetXZ=v.yz;
 }else{
  h=swellAt(base,t).x+.76*shortWaves(base,t).x+windSample(base).x*(1.-.62*smoothstep(1.,5.,shift.y));
 }
 h=mix(h,textureLod(shoals,chart(base),0.).w,0.);
 // Closed-form integration of gravity and linear air resistance.
 // Launch from the wave frame, then entrain finer drops in the gust.
 float kick=.54+.62*burst+.61*jet;
 float drift=randf(c+7u)*2.-1.;
 float loft=randf(c+8u);
 if(family){
  loft=.73*randf(bunch+8u)+.27*loft;
  drift=.77*(2.*randf(bunch+7u)-1.)+.23*drift;
 }
 vec3 velocity=vec3(-5.3+1.9*drift,(.92+3.76*loft)*kick,3.3*(randf(c+5u)-.5));
 if(spray)velocity=vec3(-9.87+4.74*drift,(2.3+5.84*loft)*kick,6.4*(randf(c+6u)-.5));
 if(spill)velocity=vec3(-9.35+2.63*drift,-1.3-3.5*impact+2.24*loft,2.2*(randf(c+6u)-.5));
 if(mist&&!spray&&!spill) velocity.y+=1.97+2.3*jet;
 float air=mist?mix(2.35,4.65,seed):.24+.57*seed;
 vec3 wind=vec3(3.45+2.35*burst,1.35+.7*jet,2.65+1.4*pulse.y);
 if(spray)wind=vec3(-7.7,.62,1.01+1.96*pulse.y);
 if(spray&&mist)velocity.y+=2.68*burst;
 if(spill&&mist)wind.x=-7.63;
 if(blast){
  velocity=vec3(-10.+3.3*drift, (.67+4.7*loft)*kick,5.1*(randf(c+51u)-.31));
  wind=vec3(-6.15,1.08,1.93);air=2.05;
 }
 if(capJet){
   // Speed relative to the moving crest, projected toward the open side.
   float flick=smoothstep(.56,.98,loft);
   float gust=.6+.31*burst+.36*jet;
   velocity=vec3(-7.1+2.66*drift,(1.35+3.7*loft+2.16*flick)*gust,4.7*(randf(c+5u)-.42));
   wind=vec3(-4.82-3.05*jet,2.46+.66*burst,2.2+.77*pulse.y);
   if(mist){velocity.y+=1.09;air=2.4+1.35*seed;}
   else{
     air=mix(1.86,.29,sqrt(bead));
     velocity.x-=1.67*loft;
     velocity.y+=1.1*loft-.66*bead;
     velocity.z+=.65*(randf(c+33u)-.5);
   }
 }
 vec3 terminal=wind-vec3(0.,9.81/air,0.);
 float driftTime=(1.-exp(-air*a))/air;
 vec3 move=terminal*a+(velocity-terminal)*driftTime;
 move+=vec3(.43*drift,.38*sin(.9*z+4.7*t+4.*age),.58*drift)*age*(mist?1.:.21);
 vec3 q=vec3(C+d+shift.x+offsetXZ.x,shift.y+h+.07,z+offsetXZ.y)+move;
 float radius=mix(.003,.016,pow(randf(c+9u),2.3));
 float fade=smoothstep(.0,.096,age)*(1.-smoothstep(.26,1.,age));
 if(daylight>.5){
   float burstWeight=smoothstep(.27,.8,.57*jet+.43*burst);
   fade*=mist?(.26+.43*burstWeight):(.95+.57*burstWeight);
   fade*=1.-.89*smoothstep(.38,.88,impact);
   fade*=smoothstep(-.24,.12,move.y);
   if(!mist)fade*=1.56;
   if(mist)fade*=1.-.91*smoothstep(.12,1.72,-move.y);
 }
 soft=mist?1.:0.;
 float size=mist?(.16+.35*seed)*(.64+2.13*age):radius;
 if(spill)size*=1.38;
 if(spray&&mist)size*=1.51;
 alpha=min(1.32,energy)*fade*(mist?(spray?.064:.072):.228);
 if(spill)alpha*=1.1;
 if(blast){
  alpha=.046*fade*min(1.1,energy)*(.28+.98*jet+.35*burst);
  size=(.28+.54*loft)*(.49+1.49*age);
 }
 if(daylight>.5){
  size*=mist?.78:1.19;
  if(!mist){
   // Keep unresolved droplets under a pixel in energy, not in geometry.
   float distanceToCamera=length(q-eye);
   float radiusM=.0028+.0096*bead;
   size=max(.0011*distanceToCamera,radiusM);
   alpha*=min(1.,1.74*radiusM/size)*(.71+.74*randf(c+521u));
   alpha*=smoothstep(.43,2.1,distanceToCamera)*(1.-smoothstep(24.,57.,distanceToCamera));
  }else if(capJet){
   size*=family?.72:1.01;
   alpha*=family?.61:.85;
  }
 }
 if(!mist){
   float z=dot(q-eye,forward);
   float meter=.56*min(size,radius);
   size=beadSize(meter,pixelWidth(z));
   alpha*=beadFade(meter,size,z);
 }
 light=sat(q.y*.084+.23+.28*loft);if(blast)light=sat(.27+.61*loft+.39*age);
 uv=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
 offset=vec2(randf(c+18u),randf(c+33u))+.084*age;
 vec3 current=terminal+(velocity-terminal)*exp(-air*a);
 if(daylight>.5){
   current-=eyeSpeed;
   vec3 ray=q-eye;
   current-=ray*dot(current,forward)/max(.4,dot(ray,forward));
 }
 vec2 screenV=vec2(dot(current,right),dot(current,up));
 vec2 axis=normalize(screenV+vec2(.001));
 float stretch=mist?(blast?1.12:1.66):min(3.6,1.+.003*length(screenV)/size);
 if(daylight>.5){
   if(capJet&&mist)axis=normalize(vec2(.23+.72*abs(axis.x),.88+.43*axis.y));
   stretch=mist?mix(1.28,2.21,seed):min(2.68,1.+.00135*length(screenV)/size);
   if(!mist)alpha/=sqrt(stretch);
 }
 backlight=pow(sat(dot(normalize(q-eye),sun)),9.);
 if(!mist)stretch=min(stretch,3.7*pixelWidth(dot(q-eye,forward))/size);
 vec2 billboard=axis*uv.y*stretch+vec2(-axis.y,axis.x)*uv.x;
 gl_Position=VP*vec4(q+size*(right*billboard.x+up*billboard.y),1.);
}`,`
in vec2 uv,offset;
in float alpha,light,soft;
in float backlight;
in float cloudKind;
out vec4 color;
void main(){
 float r2=dot(uv,uv);
 if(cloudKind>.5&&soft>.5){
  if(r2>1.)discard;
  // Integrate three slices of turbulent suspended water through a
  // spherical packet. The rim has a much shorter scattering path.
  float path=sqrt(1.-r2);
  vec2 p=offset+uv*.197;
  float density=0.,lit=0.;
  for(int i=0;i<3;i++){
   float z=(float(i)-1.)*path;
   float grain=f(p+vec2(.135,-.055)*z);
   float lump=smoothstep(.22,.76,grain+.25*(f(2.14*p+.087*z)-.5));
   lit+=lump*exp(-density*.62);
   density+=lump;
  }
  if(cloudKind>2.5){
    // Shred the wider base into forward-moving flecks before the
    // packet thins. Keep the outside transparent at the quad boundary.
    vec2 stream=offset+uv*vec2(.38,.24);
    vec4 shred=textureLod(field,stream,1.1);
    float veil=textureLod(field,stream*2.12+.081*shred.gb,2.).r;
    float depth=path*path*density;
    float shell=smoothstep(.24,1.24,depth+.86*(shred.r-.5)+.67*(veil-.5));
    shell*=.34+.66*smoothstep(.21,.71,.65*shred.r+.35*veil);
    float edge=sat(.49+.26*light+.15*uv.y+.34*(lit-.88)-.13*depth+.46*(veil-.5));
    vec3 white=mix(vec3(.31,.505,.624),vec3(1.096,1.094,1.05),edge);
    if(dusk>.5)white=white*vec3(.91,.746,.735)+vec3(.36,.186,.073)*backlight*(.42+.58*edge);
    color=vec4(white,shell*(1.-exp(-alpha*depth*1.41)));return;
  }
  float trans=exp(-alpha*path*path*density*(cloudKind<1.5?1.47:1.03));
  vec3 vapor=mix(vec3(.38,.57,.689),vec3(1.,1.,.987),sat(.15+.49*light+.17*lit+.18*uv.y));
  if(dusk>.5)vapor=vapor*vec3(.86,.704,.688)+vec3(.36,.236,.108)*backlight;
  color=vec4(vapor,1.-trans);return;
 }
 float v=f(uv*vec2(.34,.128)+offset);
 float wisps=smoothstep(.155,.85,v+.19*(f(uv*.48+offset)-.5))*(1.-smoothstep(.0,1.,r2));
 float opacity=sat(alpha*mix(1.-smoothstep(.07,.98,r2),wisps,soft));
 vec3 rgb=mix(vec3(.47,.613,.709),vec3(1.023,.969,.88),sat(light+.41*(v-.5)));
 if(daylight>.5&&soft<.5){
   float glint=exp(-10.*dot(uv-vec2(.19,.26),uv-vec2(.19,.26)));
   float edge=smoothstep(.16,.61,r2);
   rgb=mix(vec3(.32,.52,.63),vec3(.93,.959,.955),.33+.39*light+.22*edge);
   rgb+=vec3(.47,.44,.36)*glint;
   opacity*=.68+.53*glint+.34*edge;
 }
 if(dusk>.5)rgb=rgb*vec3(.92,.548,.385)+vec3(.82,.46,.165)*backlight;
 color=vec4(rgb,sat(opacity));
}
`);
// Stratify the last 0.8 s of recorded crests along each segment.
// Airborne water shares the local gust, not a single launch point.

// ── Render targets and sun highlights ──
// Render the shore from below the mean sea plane, then combine that
// reflection with a floating-point scene, bloom and depth reprojection.
const floatTargets=!!gl.getExtension('EXT_color_buffer_float');
function targetSurface(depth,mips,flow=false){
 const velocity=flow?own(gl.createTexture(),gl.deleteTexture):null;
 const fb=own(gl.createFramebuffer(),gl.deleteFramebuffer),tex=own(gl.createTexture(),gl.deleteTexture),z=depth?own(gl.createTexture(),gl.deleteTexture):null;
 let width=0,height=0;
 function begin(w,h){
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,w,h);
  if(w===width&&h===height)return;
  width=w;height=h;
  gl.activeTexture(gl.TEXTURE14);
  function make(t,internal,format,type,filter){
   gl.bindTexture(gl.TEXTURE_2D,t);
   gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,format,type,null);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,t===z?gl.NEAREST:gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,t===z?gl.DEPTH_ATTACHMENT:t===velocity?gl.COLOR_ATTACHMENT1:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  }
  make(tex,floatTargets?gl.RGBA16F:gl.RGBA8,gl.RGBA,floatTargets?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
  if(velocity)make(velocity,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.NEAREST);
  if(z)make(z,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.NEAREST);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('화면 버퍼 생성 실패');
  gl.activeTexture(gl.TEXTURE0);
 }
 function filter(unit){
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(gl.TEXTURE_2D,tex);
  if(mips)gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);
 }
 return {tex,z,begin,filter,velocity};
}
const skyProbe=targetSurface(false,true);
let skyStamp=-1,skyDusk=null;
const reflection=targetSurface(true,true),mainFrame=targetSurface(true,false,true),bloom=targetSurface(false,true);
const brightPass=program('광원 분리',planeVS,`
in vec2 st;
uniform sampler2D scene;
out vec4 color;
void main(){
 vec2 px=1./vec2(textureSize(scene,0));
 vec3 v=vec3(0.);
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){
  vec3 h=texture(scene,st+px*(vec2(i,j)*2.-1.)*.75).rgb;
  v+=max(min(vec3(4.),h*h)-vec3(.51),0.);
 }
 color=vec4(v*.25,1.);
}`);
// Scatter a small aperture response from sparse samples of the highlight
// buffer. The jitter selects actual water pixels, never sky or beach.
const solarStars=program('윤슬',`
uniform sampler2D velocityTex;
out float energy,diameter;
void main(){
 ivec2 dims=textureSize(velocityTex,0);
 int stride=(dims.x+3)/4;
 ivec2 cell=ivec2(gl_VertexID%stride,gl_VertexID/stride);
 vec3 h=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
 h+=dot(h,h.yzx+33.33);
 vec3 seed=fract((h.xxy+h.yzz)*h.zyx);
 ivec2 px=cell*4+ivec2(seed.xy*4.);
 gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;
 if(any(greaterThanEqual(px,dims)))return;
 float power=texelFetch(velocityTex,px,0).b;
 energy=smoothstep(.17,.98,power)*(.28+.91*seed.z)*(endless>.5&&dusk<.5?.37:1.);
 if(energy<.018)return;
 diameter=(7.+25.*energy)*clamp(float(dims.y)/730.,.77,1.42);
 gl_PointSize=diameter;
 gl_Position=vec4((vec2(px)+.5)/vec2(dims)*2.-1.,0.,1.);
}`,`
in float energy,diameter;
out vec4 color;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float r=length(p);
 if(r>1.)discard;
 // Six short rays, oriented by the aperture, with a tight white centre.
 vec2 q=mat2(.983,.184,-.184,.983)*p;
 float d=min(abs(q.x),abs(.5*abs(q.x)-.866*abs(q.y)));
 float ray=exp(-d*diameter*.97)*pow(1.-r,2.3);
 float core=exp(-r*r*89.);
 float halo=exp(-r*r*5.6);
 vec3 tint=mix(vec3(.86,.95,1.),vec3(1.,.84,.68),dusk);
 color=vec4(energy*(vec3(1.64*core)+tint*(1.38*ray*smoothstep(.24,.79,energy)+.21*halo)),0.);
}`);

// ── Surface intersections ──
const queryProgram=program('Sample',waterVS,'out vec4 c; void main(){c=vec4(0.);}')
const queryVA=own(gl.createVertexArray(),gl.deleteVertexArray),queryIn=own(gl.createBuffer(),gl.deleteBuffer),queryOut=own(gl.createBuffer(),gl.deleteBuffer)
gl.bindVertexArray(queryVA)
gl.bindBuffer(gl.ARRAY_BUFFER,queryIn)
gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0)
gl.enableVertexAttribArray(0)
gl.bindVertexArray(null)
const STRIDE=8, COLUMNS=385, WIDTH=40, MAX_BATCH=32
let input=new Float32Array(0),output=new Float32Array(0)
function reserve(n){
 if(input.length>=2*n)return
 const cap=2**Math.ceil(Math.log2(n))
 input=new Float32Array(2*cap)
 output=new Float32Array(STRIDE*cap)
 gl.bindBuffer(gl.ARRAY_BUFFER,queryIn)
 gl.bufferData(gl.ARRAY_BUFFER,input.byteLength,gl.DYNAMIC_DRAW)
 gl.bindBuffer(gl.ARRAY_BUFFER,queryOut)
 gl.bufferData(gl.ARRAY_BUFFER,output.byteLength,gl.STREAM_READ)
 gl.bindBuffer(gl.ARRAY_BUFFER,null)
}
// A single GPU round trip for every point in the batch.
function capture(n){
 gl.bindVertexArray(queryVA)
 gl.bindBuffer(gl.ARRAY_BUFFER,queryIn)
 gl.bufferSubData(gl.ARRAY_BUFFER,0,input,0,n*2)
 gl.bindBuffer(gl.ARRAY_BUFFER,null)
 use(queryProgram)
 gl.uniform1i(queryProgram.uniforms.pointQuery,1)
 gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,queryOut)
 gl.enable(gl.RASTERIZER_DISCARD)
 gl.beginTransformFeedback(gl.POINTS)
 gl.drawArrays(gl.POINTS,0,n)
 gl.endTransformFeedback()
 gl.disable(gl.RASTERIZER_DISCARD)
 gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,output,0,n*STRIDE)
 gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null)
 gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,null)
 gl.bindVertexArray(null)
}
function section(x,z,span=40,count=385){
 check()
 finite(x,'x');finite(z,'z')
 if(!(finite(span,'span')>0) || !Number.isInteger(count)||count<2||count>4096)
   throw new RangeError('Use a positive span and 2–4096 section points')
 reserve(count)
 for(let i=0;i<count;i++){
   input[2*i]=x+span*(i/(count-1)-.5)
   input[2*i+1]=z
 }
 capture(count)
 return Array.from({length:count},(_,i)=>{
   const k=i*STRIDE
   return {x:output[k],height:output[k+1],z:output[k+2],materialX:output[k+6]}
 })
}
// The curled lip can give several world-space y values at one (x,z).
// Intersect two rows of the displaced grid with a vertical line. Retain
// both wind displacement components and both windings, including the roof.
function layerHits(x,z,offset){
 const hits=[],r=output
 function triangle(a,b,c){
  const px=x-r[a],pz=z-r[a+2]
  const bx=r[b]-r[a],bz=r[b+2]-r[a+2],cx=r[c]-r[a],cz=r[c+2]-r[a+2]
  const det=bx*cz-bz*cx
  if(Math.abs(det)<1e-9)return
  const v=(px*cz-pz*cx)/det, w=(pz*bx-px*bz)/det, u=1-v-w
  if(Math.min(u,v,w)<-1e-5)return
  const at=k=>u*r[a+k]+v*r[b+k]+w*r[c+k]
  const height=at(1),mx=at(6)
  if(!Number.isFinite(height)||hits.some(h=>Math.abs(h.materialX-mx)<1e-4))return
  const nx=at(3),ny=at(4),nz=at(5),length=Math.hypot(nx,ny,nz)
  const normal=length>.0001?[nx/length,ny/length,nz/length]:[0,Math.sign(det),0]
  hits.push({height,normal,materialX:mx})
 }
 for(let i=0;i<COLUMNS-1;i++){
  const a=offset+i*STRIDE,b=a+STRIDE,c=a+COLUMNS*STRIDE,d=c+STRIDE
  if(x<Math.min(r[a],r[b],r[c],r[d])||x>Math.max(r[a],r[b],r[c],r[d]))continue
  triangle(a,b,c);triangle(c,b,d)
 }
 return hits.sort((a,b)=>a.height-b.height)
}
function sampleMany(points){
 check()
 if(!Array.isArray(points)||points.length>MAX_BATCH)throw new RangeError('Use an array of at most 32 probes per batch')
 if(!points.length)return []
 const n=points.length*2*COLUMNS
 reserve(n)
 let j=0
 for(const {x,z,layer='bottom',referenceY} of points){
  finite(x,'x');finite(z,'z')
  if(!['bottom','top','nearest'].includes(layer))throw new RangeError('layer must be bottom, top or nearest')
  if(layer==='nearest')finite(referenceY,'referenceY')
  for(const dz of [-.16,.16]){
   for(let i=0;i<COLUMNS;i++){
    input[j++]=x+WIDTH*(i/(COLUMNS-1)-.5)
    input[j++]=z+dz
   }
  }
 }
 capture(n)
 return points.map(({x,z,layer,referenceY},i)=>{
  const layers=layerHits(x,z,2*i*COLUMNS*STRIDE)
  if(!layers.length)return null
  let hit=layers[0]
  if(layer==='top')hit=layers[layers.length-1]
  if(layer==='nearest')for(const h of layers){
    if(Math.abs(h.height-referenceY)<Math.abs(hit.height-referenceY))hit=h
  }
  return {x,z,...hit,layers}
 })
}
function sample(x,z,options={}){
 return sampleMany([{...options,x,z}])[0]
}

// ── Lighting, composition and public API ──
const empty=own(gl.createVertexArray(),gl.deleteVertexArray)
const mesh=low?grid(320,256):grid(448,384)
const finish=program('Resolve',planeVS,`
 in vec2 st;
 uniform sampler2D scene,bloomTex;
 out vec4 color;
 void main(){
  vec3 c=texture(scene,st).rgb;
  vec3 halo=.46*textureLod(bloomTex,st,1.).rgb+.32*textureLod(bloomTex,st,2.5).rgb+.22*textureLod(bloomTex,st,4.).rgb;
  vec2 ndc=st*2.-1.;
  vec3 linear=sqrt(max(vec3(0.),c*c+.208*halo));
  linear*=vec3(.97,.956,.942)*(1.-.039*dot(ndc,ndc));
  color=vec4(film(linear),1.);
 }`)
const textureUnits={field:0,liquid:4,shoals:5,traces:6,windSea:8,ripples:9,sunMap:10,
 displacements:11,gradients:12,trailMap:13,sceneMirror:14,foamTex:15,skyRadiance:16}
let eye=[42.16,2.22,98.48],forward=[0,0,1],right=[-1,0,0],up=[0,1,0]
let VP=new Float32Array(16),mirrorVP=new Float32Array(16)
let mirrored=false,clock=19.65,lens=.51,aspect=1
function use(prog){
 const u=prog.uniforms
 gl.useProgram(prog.p)
 for(const [k,v] of Object.entries({eye,forward,right,up})){
  if(u[k])gl.uniform3fv(u[k],mirrored?[v[0],-v[1],v[2]]:v)
 }
 for(const [name,unit] of Object.entries(textureUnits))if(u[name])gl.uniform1i(u[name],unit)
 if(u.VP)gl.uniformMatrix4fv(u.VP,false,mirrored?mirrorVP:VP)
 if(u.clock)gl.uniform1f(u.clock,clock)
 if(u.aspect)gl.uniform1f(u.aspect,aspect)
 if(u.lens)gl.uniform1f(u.lens,lens)
 if(u.rawLight)gl.uniform1f(u.rawLight,prog===finish?0:1)
 if(u.viewport)gl.uniform2f(u.viewport,canvas.width,canvas.height)
 if(u.foamTex)bind(15,airyTexture)
 if(u.sceneMirror)bind(14,reflection.tex)
}
function bind(unit,tex){
 gl.activeTexture(gl.TEXTURE0+unit)
 gl.bindTexture(gl.TEXTURE_2D,tex)
 gl.activeTexture(gl.TEXTURE0)
}
function setTime(seconds){
 check()
 clock=finite(seconds,'seconds')
 gl.disable(gl.BLEND)
 gl.disable(gl.DEPTH_TEST)
 gl.bindVertexArray(empty)
 updateWind(clock)
}
function sky(){
 gl.depthMask(true)
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 gl.disable(gl.DEPTH_TEST)
 gl.depthMask(false)
 gl.bindVertexArray(empty)
 use(atmosphere)
 gl.drawArrays(gl.TRIANGLES,0,3)
 gl.enable(gl.DEPTH_TEST)
 gl.depthMask(true)
}
function drawGrid(prog,grid){
 use(prog)
 gl.bindVertexArray(grid.vao)
 gl.drawElements(gl.TRIANGLES,grid.count,gl.UNSIGNED_INT,0)
}
function cameraVector(v,name){
 if(v==null||v.length!==3)throw new TypeError(name+' must have 3 coordinates')
 return Array.from(v,x=>finite(x,name))
}
function cameraAt(t,z=106,id=1){
 const x=ridgeAt(z,t,id)-9.2
 return {eye:[x,2.22,z-7.52],target:[x,1.05,z],fov:54}
}
function render(seconds, camera={}){
 setTime(seconds)
 const view=cameraAt(seconds)
 eye=cameraVector(camera.eye??view.eye,'eye')
 const target=cameraVector(camera.target??view.target,'target')
 const lift=cameraVector(camera.up??[0,1,0],'up')
 const fov=finite(camera.fov??view.fov,'fov')
 if(fov<10||fov>140)throw new RangeError('Use a vertical FOV from 10 to 140 degrees')
 const dir=sub(target,eye)
 if(Math.hypot(...cross(dir,lift))<1e-6)throw new RangeError('Camera must look along a nonzero vector distinct from up')
 forward=normalize(dir);right=normalize(cross(forward,lift));up=cross(right,forward)
 const w=canvas.width,h=canvas.height
 if(!w||!h)throw new RangeError('Canvas has no drawable area')
 aspect=w/h;lens=Math.tan(fov*PI/360)
 VP=times(perspective(fov*PI/180,aspect,.052,760),lookAt(eye,target,up))
 mirrorVP=VP.slice()
 for(let k=4;k<8;k++)mirrorVP[k]*=-1
 // Sample sky radiance in the same coordinates used by the lip's exit ray.
 if(clock!==skyStamp||!Number.isFinite(skyStamp)){
  skyProbe.begin(512,128)
  gl.bindVertexArray(empty);use(atmosphere)
  gl.uniform1f(atmosphere.uniforms.probePass,1)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.uniform1f(atmosphere.uniforms.probePass,0)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  skyProbe.filter(16)
  gl.activeTexture(gl.TEXTURE0+16)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
  gl.activeTexture(gl.TEXTURE0)
  skyStamp=clock
 }
 const size=low?256:512
 lightSurface.begin(size,size)
 gl.enable(gl.DEPTH_TEST);gl.depthMask(true)
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 drawGrid(sunView,sunMesh)
 gl.bindFramebuffer(gl.FRAMEBUFFER,null)
 lightSurface.filter(10)
 function objects(){
  if(!camera.draw)return
  const matrix=mirrored?mirrorVP:VP
  camera.draw({gl,viewProjection:matrix,eye:mirrored?[eye[0],-eye[1],eye[2]]:eye,mirrored,time:clock})
  gl.bindVertexArray(empty)
  gl.enable(gl.DEPTH_TEST)
  gl.depthMask(true)
  gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE)
  gl.activeTexture(gl.TEXTURE0)
 }
 mirrored=true
 reflection.begin(Math.max(1,w>>1),Math.max(1,h>>1))
 sky()
 try{objects()}finally{mirrored=false}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null)
 reflection.filter(14)
 mainFrame.begin(w,h)
 sky();objects()
 gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1])
 gl.clearBufferfv(gl.COLOR,1,[128/255,128/255,0,1])
 drawGrid(nearWater,mesh)
 gl.drawBuffers([gl.COLOR_ATTACHMENT0])
 gl.bindVertexArray(empty)
 gl.depthMask(false)
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
 if(camera.spray!==false){
  use(spindrift)
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,low?90000:213000)
 }
 gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST)
 bloom.begin(Math.max(1,w>>2),Math.max(1,h>>2))
 mainFrame.filter(15);use(brightPass)
 gl.uniform1i(brightPass.uniforms.scene,15)
 gl.drawArrays(gl.TRIANGLES,0,3)
 gl.bindFramebuffer(gl.FRAMEBUFFER,null)
 gl.viewport(0,0,w,h)
 bloom.filter(14)
 use(finish)
 gl.uniform1i(finish.uniforms.scene,15);gl.uniform1i(finish.uniforms.bloomTex,14)
 gl.drawArrays(gl.TRIANGLES,0,3)
 if(!low){
  use(solarStars);bind(17,mainFrame.velocity)
  gl.uniform1i(solarStars.uniforms.velocityTex,17)
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
  gl.drawArrays(gl.POINTS,0,Math.ceil(w/4)*Math.ceil(h/4))
  gl.disable(gl.BLEND)
 }
 gl.depthMask(true)
 gl.bindVertexArray(null)
 return VP
}
skyStamp=NaN
setTime(options.time??19.65)
return Object.freeze({setTime,render,sample,sampleMany,section,cameraAt,resize,dispose,
 get time(){return clock},canvas,gl})
}

root.AlbaWaves = Object.freeze({create, ridgeAt, version: '1.0.0'});
})(globalThis);
