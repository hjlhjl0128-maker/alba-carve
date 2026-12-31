// ALBA Waves example · MIT · Copyright (c) 2026 hjlhjl0128-maker
// A small spar buoy. This example follows the water kinematically.
// Render and reflection read one pose shared by the two passes.
(function(root) {
'use strict'
function makeBuoy(sea) {
  const gl=sea.gl
  const mesh=[], red=[.98,.175,.056], ivory=[.97,.94,.79], steel=[.16,.23,.25], lamp=[1.65,1.12,.39]
  const unit=v=>{
    const d=Math.hypot(...v)||1
    return v.map(x=>x/d)
  }
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  // Revolve a tapered segment around the line from a to b.
  function tube(a,b,r0,r1,color,n=36) {
    const d=b.map((v,i)=>v-a[i]),axis=unit(d)
    const s=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),f=cross(s,axis)
    function point(i,end){
      const theta=i*Math.PI*2/n
      const norm=s.map((v,j)=>v*Math.cos(theta)+f[j]*Math.sin(theta))
      const pos=norm.map((v,j)=>(end?b:a)[j]+v*(end?r1:r0))
      const normal=unit(norm.map((v,j)=>v+axis[j]*(r0-r1)/Math.hypot(...d)))
      mesh.push(...pos,...normal,...color)
    }
    for(let i=0;i<n;i++){
      point(i,0);point(i+1,0);point(i,1)
      point(i+1,0);point(i+1,1);point(i,1)
    }
  }
  function lathe(y0,y1,r0,r1,color){tube([0,y0,0],[0,y1,0],r0,r1,color)}
  lathe(-.46,-.07,.12,.4,steel)
  lathe(-.07,.19,.4,.39,red)
  lathe(.19,.228,.407,.407,steel)
  lathe(.228,.302,.402,.34,red)
  lathe(.302,.31,.34,.18,ivory)
  lathe(.31,.48,.18,.141,red)
  lathe(.48,.63,.141,.123,ivory)
  lathe(.63,.845,.123,.092,red)
  lathe(.845,.876,.162,.162,steel)
  lathe(.876,.88,.162,.075,ivory)
  lathe(.88,.98,.068,.055,lamp)
  lathe(.98,1.01,.072,.044,steel)
  lathe(1.01,1.048,.044,0,steel)
  for(let i=0;i<4;i++){
    const x=Math.cos(i*Math.PI/2),z=Math.sin(i*Math.PI/2)
    tube([.282*x,.3,.282*z],[.117*x,.86,.117*z],.014,.011,ivory,9)
    tube([.12*x,.86,.12*z],[.051*x,1.011,.051*z],.009,.006,steel,8)
  }
  const p=gl.createProgram(),vao=gl.createVertexArray(),vbo=gl.createBuffer()
  function shader(type,source){
    const s=gl.createShader(type)
    gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+source)
    gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s))
    gl.attachShader(p,s);gl.deleteShader(s)
  }
  shader(gl.VERTEX_SHADER,`
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 pigment;
    uniform mat3 frame;
    uniform mat4 projection;
    uniform vec3 origin;
    out vec3 tint,world,N;
    void main(){
      N=frame*normal;
      tint=pigment;
      world=origin+frame*position;
      gl_Position=projection*vec4(world,1.);
    }`)
  shader(gl.FRAGMENT_SHADER,`
    in vec3 tint,world,N;
    uniform vec3 eye;
    out vec4 color;
    void main(){
      vec3 n=normalize(N),v=normalize(eye-world);
      vec3 l=normalize(vec3(-.433,.109,.9014));
      float spec=pow(max(0.,dot(n,normalize(v+l))),42.);
      vec3 fill=mix(vec3(.26,.43,.49),vec3(.90,.90,.97),.5+.5*n.y);
      vec3 gold=vec3(1.,.67,.32);
      vec3 c=tint*(fill+gold*max(.0,dot(n,l)))+gold*(.53*spec+.21*pow(1.-abs(dot(n,v)),3.));
      color=vec4(tint.r>1.?tint:c,1.);
    }`)
  gl.linkProgram(p)
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW)
  for(let i=0;i<3;i++){
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i)
  }
  gl.bindVertexArray(null)
  const u=Object.fromEntries(['origin','frame','projection','eye'].map(k=>[k,gl.getUniformLocation(p,k)]))
  let pose=null
  function update(x,z){
    // One readback for the centre and four surrounding points.
    const r=.3
    const [centre,left,right,back,front]=sea.sampleMany(
      [[0,0],[-r,0],[r,0],[0,-r],[0,r]].map(([dx,dz])=>({x:x+dx,z:z+dz,layer:'bottom'})))
    if(!centre){pose=null;return null}
    let up=centre.normal
    if(left&&right&&back&&front){
      // Average over the hull footprint to reject short-wave normal flicker.
      const dx=(right.height-left.height)/(2*r),dz=(front.height-back.height)/(2*r)
      up=unit([-.57*dx,1,-.57*dz])
    }
    const across=unit(cross(up,[0,0,1])),along=cross(across,up)
    pose={origin:[x,centre.height-.018,z],frame:[...across,...up,...along]}
    return centre
  }
  function draw({viewProjection,eye}){
    if(!pose)return
    gl.useProgram(p);gl.bindVertexArray(vao)
    gl.uniformMatrix4fv(u.projection,false,viewProjection)
    gl.uniformMatrix3fv(u.frame,false,pose.frame)
    gl.uniform3fv(u.origin,pose.origin);gl.uniform3fv(u.eye,eye)
    gl.drawArrays(gl.TRIANGLES,0,mesh.length/9)
  }
  function dispose(){gl.deleteBuffer(vbo);gl.deleteVertexArray(vao);gl.deleteProgram(p)}
  return {update,draw,dispose}
}
root.makeBuoy=makeBuoy
})(globalThis)
