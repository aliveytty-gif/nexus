"use client";
import {useEffect,useRef} from "react";
import styles from "./nix.module.css";

// Analytic 3D surfaces rendered directly in WebGL, with no external assets.
const vertex=`attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const fragment=`precision highp float;
uniform vec2 res, gaze;uniform float time, thinking, hover;
float ell(vec3 p,vec3 r){return (length(p/r)-1.)*min(min(r.x,r.y),r.z);}
float rounded(vec3 p,vec3 b,float r){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
vec2 pick(vec2 a,vec2 b){return a.x<b.x?a:b;}
vec2 model(vec3 p){
 float tilt=.12*sin(time*1.6)+gaze.x*.13;
 p.xy=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p.xy;
 float yaw=gaze.x*.38+.13*sin(time*.8);
 p.xz=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*p.xz;
 p.y-=.035*sin(time*2.);
 vec2 d=vec2(rounded(p-vec3(0.,.39,0.),vec3(.39,.29,.26),.19),1.);
 d=pick(d,vec2(rounded(p-vec3(0.,.39,.30),vec3(.34,.22,.07),.13),2.));
 float blink=1.-.91*exp(-pow((mod(time+1.,5.4)-2.7)*24.,2.));
 vec3 eye=p-vec3(gaze.x*.055,.43+gaze.y*.035,.487);
 eye.x=abs(eye.x)-.175;
 d=pick(d,vec2(rounded(eye,vec3(.047,(.076+thinking*.025)*blink,.011),.023),3.));
 d=pick(d,vec2(ell(p-vec3(0.,-.33,0.),vec3(.32,.33,.25)),1.));
 d=pick(d,vec2(ell(p-vec3(0.,-.32,.225),vec3(.115,.12,.038)),3.));
 vec3 side=p;side.x=abs(side.x);
 d=pick(d,vec2(ell(side-vec3(.55,.38,0.),vec3(.115,.15,.13)),4.));
 d=pick(d,vec2(ell(side-vec3(.40,-.28+.035*sin(time*3.),0.),vec3(.115,.25,.13)),1.));
 d=pick(d,vec2(ell(side-vec3(.18,-.67,0.),vec3(.125,.12,.19)),4.));
 return d;
}
vec3 normal(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(model(p+e.xyy).x-model(p-e.xyy).x,model(p+e.yxy).x-model(p-e.yxy).x,model(p+e.yyx).x-model(p-e.yyx).x));}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*res)/res.y*2.15;
 vec3 ro=vec3(0.,.04,3.8),rd=normalize(vec3(uv,-3.5));float t=0.;vec2 hit=vec2(1.,0.);
 for(int i=0;i<64;i++){hit=model(ro+rd*t);if(hit.x<.002||t>5.)break;t+=max(hit.x*.8,.001);}
 if(t>5.||hit.x>.005){float a=.13*exp(-dot(uv-vec2(0.,-.83),uv-vec2(0.,-.83))*vec2(9.,100.).x);a*=exp(-pow((uv.y+.83)*14.,2.));gl_FragColor=vec4(.45,.16,.9,a);return;}
 vec3 p=ro+rd*t,n=normal(p),v=-rd;
 vec3 l=normalize(vec3(-.6,.9,1.)),r=reflect(rd,n);
 float fres=pow(1.-max(dot(n,v),0.),3.);
 float strip=pow(max(0.,1.-abs(r.x+.35)*2.8),8.)*.7+pow(max(0.,1.-abs(r.y-.65)*3.),6.)*.55;
 float spec=pow(max(dot(reflect(-l,n),v),0.),35.);
 vec3 col=vec3(.065,.075,.095)*(1.+2.*max(dot(n,l),0.))+vec3(.7,.73,.85)*strip+spec*.6+fres*vec3(.25,.13,.43);
 if(hit.y==2.)col=vec3(.009,.012,.024)+strip*vec3(.18,.20,.27)+spec*.55+fres*.12;
 if(hit.y==3.)col=vec3(.95,.18,.72)*(1.05+.28*sin(time*5.)*thinking)+vec3(.23,.18,.3);
 if(hit.y==4.)col*=.68;
 col+=vec3(.18,.035,.28)*max(0.,-n.y)*(1.+thinking*sin(time*5.))*.3;
 gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(.78)),1.);
}`;
export function NixModel({thinking=false}:{thinking?:boolean}){
 const ref=useRef<HTMLCanvasElement>(null);
 const active=useRef(thinking);
 useEffect(()=>{active.current=thinking},[thinking]);
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return;
  const gl=canvas.getContext("webgl",{alpha:true,antialias:false,premultipliedAlpha:false});if(!gl)return;
  function compile(type:number,source:string){const shader=gl!.createShader(type);if(!shader)return null;gl!.shaderSource(shader,source);gl!.compileShader(shader);if(!gl!.getShaderParameter(shader,gl!.COMPILE_STATUS)){gl!.deleteShader(shader);return null}return shader}
  const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);
  if(!vs||!fs){if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);return}
  const program=gl.createProgram();if(!program){gl.deleteShader(vs);gl.deleteShader(fs);return}
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return}
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.useProgram(program);const attr=gl.getAttribLocation(program,"p");gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
  const u=(name:string)=>gl.getUniformLocation(program,name);
  const resolution=u("res"),clock=u("time"),eyes=u("gaze"),busy=u("thinking");
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  let x=0,y=0,tx=0,ty=0,frame=0,last=0;
  const pointer=(e:PointerEvent)=>{const r=canvas.getBoundingClientRect();tx=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width/2)/170));ty=Math.max(-1,Math.min(1,-(e.clientY-r.top-r.height/2)/170))};
  function draw(now:number){frame=0;if(document.hidden)return;if(now-last>=32||!last){last=now;const r=canvas!.getBoundingClientRect();if(r.width&&r.height){const w=Math.min(144,Math.ceil(r.width*Math.min(devicePixelRatio,1.5))),h=Math.min(160,Math.ceil(r.height*Math.min(devicePixelRatio,1.5)));if(canvas!.width!==w||canvas!.height!==h){canvas!.width=w;canvas!.height=h}gl!.viewport(0,0,w,h);x+=(tx-x)*.12;y+=(ty-y)*.12;gl!.uniform2f(resolution,w,h);gl!.uniform1f(clock,reduced.matches?0:now/1000);gl!.uniform2f(eyes,reduced.matches?0:x,reduced.matches?0:y);gl!.uniform1f(busy,active.current?1:0);gl!.drawArrays(gl!.TRIANGLES,0,3)}}frame=requestAnimationFrame(draw)}
  function visibility(){if(document.hidden){cancelAnimationFrame(frame);frame=0}else if(!frame)frame=requestAnimationFrame(draw)}
  document.addEventListener("visibilitychange",visibility);window.addEventListener("pointermove",pointer,{passive:true});visibility();
  return()=>{cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pointermove",pointer);gl.deleteBuffer(buffer);gl.deleteProgram(program)};
 },[]);
 return <canvas ref={ref} className={styles.mascot} aria-hidden="true"/>;
}
