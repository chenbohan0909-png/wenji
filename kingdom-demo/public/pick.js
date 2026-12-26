(()=>{
 const page=$('#pick')
 const traits=['沉稳 · 谋定后动','机敏 · 喜欢追问','严谨 · 注重细节','温和 · 循序渐进','爽朗 · 果断出击','冷静 · 善于排除']
 let who
 function silence(){stopSample();$('#listen').textContent='▷ 试听原声'}
 function show(i){
  silence();who=i;$('.model').setAttribute('aria-label',cast[i][0])
  page.style.setProperty('--scene','url("wide/'+i+'.webp")')
  page.style.setProperty('--tone',state.t<0?inks[i]:'var(--c)')
  costume($('.model'),i)
  $('#pick .rail strong').textContent=state.t<0?'选择对手':['三国正史','水浒传','古代皇帝'][state.t]
  $('#rname').textContent=cast[i][0];$('#animal').textContent=cast[i][1]
  $('#trait').textContent=traits[i];$('#strategy').textContent=cast[i][4]
  $('#number').textContent='0'+(i+1)+' / 06'
  Array.from($('#faces').children).forEach((b,j)=>b.setAttribute('aria-pressed',j===who))

 }
 cast.forEach(([name],i)=>{let b=document.createElement('button');b.innerHTML='<img alt="" src="'+look(i)+'">'+name;b.onclick=()=>show(i);$('#faces').append(b)})
 $('#swap').onclick=()=>{Array.from($('#faces').children).forEach((b,j)=>{b.querySelector('img').src=look(j)})
  page.showModal();show(state.who)}
 $('#leave').onclick=()=>page.close()
 page.onclose=silence
 $('#confirmRole').onclick=()=>{state.who=who;page.close();render()}
 $('#listen').onclick=async()=>{if(!audio.paused)return silence();try{await playSample(who);if(audio.paused)return;$('#listen').textContent='Ⅱ 暂停试听'}catch{$('#listen').textContent='重新试听'}}
 audio.addEventListener('ended',silence)
 if(location.hash==='#pick')$('#swap').click()
})()

// 六位角色共用一个渲染表面。只读画面与偏好，不接触对局内容。
;(()=>{
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const canvas=document.createElement('canvas'),layer=document.createElement('div')
 layer.className='motion7';layer.setAttribute('aria-hidden','true');layer.append(canvas)
 // 以原画等比缩至 1200 宽的坐标标定左右眼中心、半宽、半高。
 const eyes={
 N:[[286,272,29,7,373,263,25,7],[311,288,29,10,415,262,26,12],[278,248,25,7,356,235,22,7],[309,240,25,15,398,223,22,15],[282,252,28,9,371,238,25,8],[270,260,25,9,348,246,23,9]],
 S:[[575,367,34,9,689,354,29,9],[610,345,29,10,729,312,32,13],[507,413,31,8,632,390,28,8],[527,301,34,19,653,275,31,19],[586,295,35,11,707,272,33,11],[579,317,35,13,690,290,31,13]],
 W:[[613,319,37,10,733,300,31,10],[642,356,33,11,766,318,33,14],[554,368,36,11,688,343,32,12],[625,285,36,21,758,255,33,21],[587,274,35,11,702,249,32,11],[541,324,38,13,661,303,34,14]],
 E:[[609,359,30,8,710,347,25,8],[565,372,29,10,683,340,30,13],[521,336,33,10,631,316,29,10],[600,311,32,18,713,287,30,18],[590,318,34,10,704,294,30,10],[576,324,34,12,684,303,28,13]]
 }
 // 每耳独立的耳根、末端和轮廓。耳部只读取透明人物层。
 // 全景以 600 宽、主题以 360 宽标点。未画兽耳的角色无耳部控制点。
 const ears={
  N:[
   [[110,85,78,36,'M67 19 L139 67 L99 111 Q69 88 67 19Z'],[202,65,210,9,'M173 54 L213 -8 L239 77Z']],
   [[103,67,85,39,'M72 26 L118 55 L98 78 L83 66Z'],[192,55,201,28,'M173 47 L209 12 L215 62Z']],
   [[130,45,35,113,'M19 129 Q41 45 132 23 L135 54 Q84 117 19 129Z'],[188,51,276,126,'M184 34 Q254 39 294 141 Q224 134 184 55Z']],
   [[109,75,86,57,'M88 59 Q94 46 115 63 L99 83Z'],[181,59,208,44,'M181 58 Q204 23 211 66Z']]],
  S:[
   [[147,65,122,19,'M110 7 L166 46 L137 78 L115 68Z'],[213,50,219,4,'M188 42 L218 -9 L249 47 L233 56Z']],
   [[119,84,95,59,'M85 52 L130 64 L114 92 L93 86Z'],[198,72,214,41,'M187 63 L220 29 L221 78Z']],
   [[125,23,36,92,'M24 107 Q23 48 123 4 L128 29 Q82 93 24 107Z'],[196,30,273,100,'M191 9 Q252 10 292 117 Q236 116 195 42Z']],
   [[144,55,129,32,'M119 27 Q140 18 160 40 L140 65 Q120 64 119 27Z'],[211,43,226,21,'M198 34 Q232 -6 245 52 L224 53Z']]],
  W:[
   [[148,65,124,33,'M121 27 L167 55 L137 82Z'],[218,45,220,4,'M194 40 L218 -9 L251 48Z']],
   [[122,61,100,23,'M90 9 L139 39 L123 75 L106 63Z'],[222,45,238,5,'M203 34 L246 -9 L250 54Z']],
   [[150,17,55,96,'M37 110 Q71 16 157 -8 L151 29 Q94 109 37 110Z'],[198,24,301,111,'M188 -3 Q268 -4 323 127 Q265 126 201 35Z']],
   [[149,42,134,25,'M122 15 L158 27 L144 58 L121 48Z'],[211,31,223,11,'M198 24 Q234 -16 237 38Z']]],
  E:[
   [[130,86,108,46,'M101 39 L151 67 L124 94Z'],[218,63,228,17,'M199 53 L234 4 L238 62Z']],
   [[123,56,103,24,'M91 11 L146 41 L116 74Z'],[204,46,217,11,'M186 38 L223 -2 L231 56Z']],
   [[151,26,63,91,'M44 111 Q64 36 149 3 L155 32 Q98 104 44 111Z'],[207,29,285,90,'M202 7 Q272 12 308 110 Q254 104 205 43Z']],
   [[145,57,133,36,'M123 27 L158 42 L141 72 L122 56Z'],[216,51,224,27,'M200 44 Q222 4 241 48Z']]]
 }
 const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true})
 if(!gl)return
 const program=gl.createProgram()
 function shader(type,code){
  const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
 }
 shader(gl.VERTEX_SHADER,`attribute vec2 xy;varying vec2 uv;
 void main(){uv=vec2(xy.x,-xy.y)*.5+.5;gl_Position=vec4(xy,0.,1.);}`)
 shader(gl.FRAGMENT_SHADER,`precision highp float;
 varying vec2 uv;
 uniform sampler2D art;
 uniform vec4 rig,pose,a,b,leftEar,rightEar;
 uniform sampler2D earMask,scene;
 uniform float h,time,breath,blink,role,wide,gold;
 vec4 ink(vec2 p){return texture2D(art,p/vec2(1200.,h));}
 vec4 lid(vec2 p,vec4 e,float slant,vec4 c){
  vec2 d=p-e.xy;
  float x=d.x/e.z, y=d.y-slant*d.x;
  // 绯宁三张表情原画。保留每张原稿的眼线、虹膜、眼白与肤色过渡。
  if(role==1.){
   if(blink>.81||abs(d.x)>48.||abs(d.y)>36.)return c;
   vec2 q=wide>.5?vec2(116.,197.)+d*1.393:
    rig.xy+vec2(d.x*rig.z,d.y*rig.w);
   vec2 r=q-vec2(119.,195.);
   float m=1.-smoothstep(.74,1.,length(vec2(r.x/57.,(r.y+r.x*.21)/28.)));
   vec2 tex=q+vec2(blink>.34?200.:0.,420.);
   vec4 key=texture2D(earMask,tex/vec2(1200.,720.));
   return mix(c,key,m);
  }
  if(abs(x)>1.19||abs(y)>2.*e.w)return c;
  float arch=max(0.,1.-x*x);
  float edge=smoothstep(.86,1.15,abs(x));
  float curve=e.w*(.34+.42*arch);
  float line=mix(-e.w*1.04*arch,curve,blink);
  float ellipse=length(vec2(.81*x,y/(1.66*e.w)));
  float mask=(1.-edge)*(1.-smoothstep(.72,1.1,ellipse));
  vec3 skin=ink(e.xy+vec2(d.x*.19,slant*d.x*.19+1.62*e.w)).rgb;
  skin=mix(skin,vec3(1.,.77,.63),.36)*(.96+.04*x-.06*arch);
  if(role==0.||role==2.){
   // 眼角渐细，保留眉毛、镜框和原画眼下阴影。
   line=mix(-e.w*arch,e.w*(.09+.49*arch),blink);
   skin=mix(skin,ink(e.xy+vec2(d.x*.65,slant*d.x*.65+1.44*e.w)).rgb,.34);
  }
  float lash=(1.-smoothstep(.9,3.4,abs(y-line)))*smoothstep(0.,.25,1.-abs(x));
  if(role==0.||role==2.)lash*=.92*smoothstep(.0,.52,arch);
  vec3 closed=mix(skin,vec3(.15,.055,.038),lash);
  float cover=smoothstep(y-2.,y+2.,line)+smoothstep(.64,.94,blink);
  if(role==0.||role==2.)cover=smoothstep(y-1.6,y+1.6,line)+smoothstep(.83,1.,blink);
  return mix(c,vec4(closed,1.),mask*min(1.,cover)*smoothstep(0.,.42,blink));
 }
 // 每只耳朵作为独立贴片，围绕耳根刚性旋转。遮罩只控制合成透明度。
 vec2 rotateAt(vec2 p,vec2 pivot,float theta){
  float c=cos(theta),s=sin(theta);
  return pivot+mat2(c,s,-s,c)*(p-pivot);
 }
 float coverage(vec2 p,float side){
  vec2 m=texture2D(earMask,p/vec2(1200.,720.)).rg;
  return side<0.?m.r:m.g;
 }
 vec4 ear(vec2 p,vec4 base,vec4 joint,float side){
  float t=mod(time+role*.43+(side>0.?4.7:0.),6.8);
  if(t<.75||t>1.96)return base;
  float listen=smoothstep(.75,1.04,t)*(1.-smoothstep(1.20,1.96,t));
  vec2 q=rotateAt(p,joint.xy,side*listen*(role==3.?.054:role==4.?.065:role==2.?.091:.058));
  float old=coverage(p,side),now=coverage(q,side);
  // 耳根处保持与头发连接，尖端随耳骨转动，避免边缘双影。
  if(role<=2.){
   vec2 bone=joint.zw-joint.xy;
   float reach=dot(p-joint.xy,bone)/dot(bone,bone);
   float weight=smoothstep(.03,.48,reach)*smoothstep(.03,.87,max(old,now));
   // 遮罩外必须保留已合成的尾巴。两只耳朵也不互相重置。
   if(weight<=0.)return base;
   return ink(mix(p,q,weight));
  }
  vec4 piece=ink(q);
  return mix(base,piece,max(old,now));
 }
 void main(){
  vec2 screen=uv*vec2(1200.,h);
  vec2 face=(a.xy+b.xy)*.5;
  float unit=distance(a.xy,b.xy);
  vec2 neck=face+vec2(0.,1.43*unit);
  vec2 waist=face+vec2(0.,3.85*unit);
  // 腰、颈两级关节。脸内使用同一刚性变换，权重过渡只在衣领。
  float lift=unit*(.037*(breath+1.)+pose.z);
  if(role<=2.)lift=unit*(.034*breath+pose.z*.73);
  vec2 torso=rotateAt(screen-vec2(0.,lift),waist,pose.x);
  vec2 head=rotateAt(torso,neck,pose.y);
  float collar=smoothstep(1.17,1.95,(torso.y-face.y)/unit);
  // 墨川的眼镜、帽子和耳朵共用头部坐标，肩部以下跟随躯干。
  if(role==2.)collar=smoothstep(1.04,1.88,(torso.y-face.y)/unit);
  vec2 p=mix(head,torso,collar);
  if(role==0.){
   // 青衡以颈根为轴。下颌以上整体转动，在两肩和领口收住。
   vec2 local=(screen-face)/unit;
   float shoulder=smoothstep(.55,1.65,abs(local.x));
   float weight=1.-smoothstep(1.04-.56*shoulder,1.72-.53*shoulder,local.y);
   vec2 nod=rotateAt(screen-vec2(0.,unit*pose.z),neck,pose.y);
   p=mix(screen,nod,weight);
  }
  if(role==1.){
   vec2 local=(screen-face)/unit;
   float left=1.-smoothstep(-1.42,-.46,local.x);
   float w=smoothstep(1.05,2.26,local.y+left*.86);
   float finger=1.-smoothstep(.18,.43,abs(local.x+1.04));
   w=max(w,finger*smoothstep(.32,.86,local.y));
   w*=smoothstep(.32,.59,local.y);
   vec2 body=rotateAt(screen-vec2(0.,lift*.72),neck,pose.x*.72);
   p=mix(screen,body,w);
  }
  vec4 c=ink(p);
  if(role==2.){
   // 各套尾根、发梢外界、尾尖上界。采样前后均限制在发束外。
   vec2 root=rig.xy;
   float above=root.y-torso.y+.36*(torso.x-root.x);
   float tail=smoothstep(0.,.70*unit,above)*smoothstep(rig.w,rig.w+12.,torso.y);
   if(tail>0.&&torso.x>rig.z){
    vec2 swing=rotateAt(torso,root,pose.w*tail);
    float gap=min(torso.x,swing.x)-rig.z;
    c=ink(mix(p,swing,smoothstep(0.,12.,gap)));
   }
  }
  if(role>=1.&&role<=4.&&p.y<510.){
   c=ear(p,c,leftEar,-1.);
   c=ear(p,c,rightEar,1.);
  }
  if(role==1.||blink>.001){
   float slope=(b.y-a.y)/(b.x-a.x);
   c=lid(p,a,slope+.06,c);
   if(role!=1.)c=lid(p,b,slope-.06,c);
  }
  c.rgb*=1.+gold*max(0.,1.-uv.x*1.65-uv.y*.62)*vec3(.19,.067,-.065);
  if(wide>.5)c+=texture2D(scene,uv)*(1.-c.a);
  gl_FragColor=c;
 }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))return
 gl.useProgram(program)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW)
 const pos=gl.getAttribLocation(program,'xy')
 gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(pos)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 const u={}
 for(const k of 'rig pose a b leftEar rightEar h time breath blink role wide gold'.split(' '))u[k]=gl.getUniformLocation(program,k)
 const stencil=document.createElement('canvas')
 stencil.width=1200;stencil.height=720
 const brush=stencil.getContext('2d')
 gl.activeTexture(gl.TEXTURE1)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.uniform1i(gl.getUniformLocation(program,'earMask'),1)
 gl.activeTexture(gl.TEXTURE0)
 const plate=gl.createTexture()
 gl.activeTexture(gl.TEXTURE2)
 gl.bindTexture(gl.TEXTURE_2D,plate)
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
 gl.uniform1i(gl.getUniformLocation(program,'scene'),2)
 gl.activeTexture(gl.TEXTURE0)
 const poses=['open6','half6'].map(name=>{
  const img=new Image();img.src='layers/'+name+'.png';return img
 })
 function setEars(theme,i){
  const k=theme==='N'?2:1200/360
  brush.clearRect(0,0,1200,720)
  brush.save();brush.scale(k,k)
  brush.filter='blur(6px)'
  ears[theme][i-1]?.forEach(([x,y,tx,ty,path],j)=>{
   brush.fillStyle=j?'lime':'red';brush.fill(new Path2D(path))
   gl.uniform4fv(j?u.rightEar:u.leftEar,[x*k,y*k,tx*k,ty*k])
  })
  brush.restore()
  brush.save()
  brush.filter=({N:"blur(0.4px)",S:"blur(1.5px)",W:"blur(1.25px)",E:"blur(1.15px)"})[theme]
  if(i===1)poses.forEach((img,j)=>brush.drawImage(img,50,130,140,140,50+j*200,550,140,140))
  brush.restore()
  gl.activeTexture(gl.TEXTURE1)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,stencil)
  gl.activeTexture(gl.TEXTURE0)
 }
 let host,key='',ticket=0,frame=0,last=0,role,start=0,next=0,delay=0
 const mobilePick=matchMedia('(max-width:800px) and (orientation:portrait)')
 const mobile=matchMedia('(max-width:850px)')
 function clear(){
  ticket++;cancelAnimationFrame(frame);host?.classList.remove('live7');layer.remove();host=null
 }
 // 每行依次为时间、肩部旋转角、头部相对角和下沉量（以眼距为单位）。
 const tracks=[
  [[0,0,0,0],[.58,0,0,0],[1.36,0,-2.32,.042],[1.92,0,-2.02,.018],[2.9,0,.54,-.018],[3.82,0,0,0],[6,0,0,0]],
  [[0,0,0,0],[1.25,.75,0,-.02],[2.1,0,0,0],[3.15,-.65,0,.01],[4.35,0,0,0]],
  [[0,0,0,0],[.55,0,0,0],[1.38,.48,2.15,.056],[2.07,.39,1.93,.05],[2.63,-.37,-.85,-.025],[3.54,0,0,0],[5.6,0,0,0]],
  [[0,0,0,0],[1.15,0,0,0],[1.68,-.67,-2.85,-.046],[2.13,-.5,-2.56,-.026],[2.93,.18,.54,.014],[3.55,0,0,0],[5.15,0,0,0]],
  [[0,0,0,0],[.52,0,0,0],[.87,.38,.52,.038],[1.35,-.8,-1.6,-.062],[1.88,-.58,-1.32,-.045],[2.84,0,0,0],[4.86,0,0,0]],
  [[0,0,0,0],[.7,0,0,0],[1.91,.84,2.04,-.034],[2.44,.76,1.92,-.025],[3.98,-.16,-.32,.012],[4.86,0,0,0],[6.36,0,0,0]]
 ]
 function act(t){
  const track=tracks[role],at=t%track[track.length-1][0]
  const j=track.findIndex(k=>k[0]>at),a=track[j-1],b=track[j]
  const x=(at-a[0])/(b[0]-a[0]),ease=x*x*(3-2*x)
  // 连续同向动作保留速度，只有换向和休止才停下。
  function value(k){
   if(role>2)return a[k]+(b[k]-a[k])*ease
   const slope=i=>(track[i+1][k]-track[i][k])/(track[i+1][0]-track[i][0])
   function tangent(i){
    if(i<=0||i>=track.length-1)return 0
    const l=slope(i-1),r=slope(i)
    return l*r<=0?0:2*l*r/(l+r)
   }
   return a[k]+(b[k]-a[k])*ease+(b[0]-a[0])*x*(1-x)*((1-x)*tangent(j-1)-x*tangent(j))
  }
  gl.uniform4f(u.pose,value(1)*Math.PI/180,value(2)*Math.PI/180,value(3),.076*Math.sin(t*1.78)+.026*Math.sin(t*3.1))
 }
 function animate(now){
  if(!host?.isConnected||gl.isContextLost()){clear();return}
  frame=requestAnimationFrame(animate)
  const dt=now-next
  if(now-last<(dt>=0&&dt<delay?12:30))return
  last=now
  const t=(now-start)/1000
  const phase=dt/delay
  const blink=phase<0||phase>1 ? 0 : role===1
   ? Math.min(1,phase/.21,(1-phase)/.39)
   : role===0||role===2
    ? .5-.5*Math.cos(Math.PI*Math.min(1,phase/.36,(1-phase)/.54))
    : Math.sin(Math.PI*Math.pow(phase,.8))**.68
  if(dt>delay)next=now+(role===1?1520:1080)+Math.random()*900+role*34
  gl.uniform1f(u.blink,blink)
  act(t)
  gl.uniform1f(u.time,t)
  gl.uniform1f(u.breath,Math.sin(t*6.283/[4.3,3.4,4.2,3.6,3.2,4.6][role]))
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
 }
 let textureRatio
 function sync(){
  const pick=$('#pick'),ready=$('#ready')
  const id=(pick.open?pick:document.body).dataset.portrait
  const wide=id?.[0]==='N'
  const node=pick.open?(wide&&!mobilePick.matches?pick:$('.model')):ready.open?$('#round .stand, #round .land6'):wide?$('main'):$('#bust')
  if(!id||!node||state.still||reduce.matches||document.hidden||dialog.open||gl.isContextLost()||!node.clientHeight){clear();return}
  const stamp=[id,node.clientWidth,node.clientHeight,innerWidth,innerHeight].join('/')
  if(host===node&&stamp===key)return
  clear();host=node;key=stamp
  const request=ticket,theme=id[0],i=Number(id[1])
  // 同一角色切换容器或调整窗口时，沿用已上传的纹理。
  async function loadTexture(){
   if(id===canvas.dataset.asset)return
   const img=new Image(),bg=new Image()
   img.src=wide?'layers/person'+i+'.webp':'themed/'+id+'.webp'
   if(wide)bg.src='layers/scene'+i+'.webp'
   await Promise.all([img,...(wide?[bg]:[]),...(i===1?poses:[])].map(pic=>pic.decode()))
   if(request!==ticket||!node.isConnected)return
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
   if(wide){
    gl.activeTexture(gl.TEXTURE2)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bg)
    gl.activeTexture(gl.TEXTURE0)
   }
   setEars(theme,i)
   start=performance.now();next=start+800+Math.random()*850;role=i;delay=i===1?440:195
   textureRatio=img.width/img.height
   canvas.dataset.asset=id
   canvas.dataset.sourceWidth=img.width
  }
  loadTexture().then(()=>{
   if(request!==ticket||!node.isConnected)return
   const e=eyes[theme][i]
   gl.uniform4fv(u.a,e.slice(0,4));gl.uniform4fv(u.b,e.slice(4))
   // 绯宁表情图的眼心、横纵采样比。默认版沿用原坐标。
   const wink={N:[116,197,1.393,1.393],S:[124,197,1.18,1.15],W:[125,198,1.13,1.12],E:[121,195,1.21,1.19]}
   const tails={N:[448,356,414,218],S:[892,648,839,454],W:[934,610,844,314],E:[812,555,749,296]}
   if(i===1||i===2)gl.uniform4fv(u.rig,(i===1?wink:tails)[theme])
   const ratio=textureRatio
   gl.uniform1f(u.h,1200/ratio);gl.uniform1f(u.role,i)
   gl.uniform1f(u.wide,+wide);gl.uniform1f(u.gold,+(theme==='E'))
   layer.style.top=node===pick?getComputedStyle(pick,'::before').top:''
   node.prepend(layer)
   const w=layer.clientWidth,h=layer.clientHeight
   let height=Math.min(h,w/ratio),fx=.5,fy=1
   if(wide){
    const css=getComputedStyle(node,node===pick?'::before':null)
    layer.style.setProperty('--veil',css.backgroundImage.split(', url(')[0])
    height=Math.max(h,w/ratio)
    if(pick.open){fx=node===pick ? .27 : .19;fy=node===pick ? .15 : .30}
    else{
     fx=.28;fy=0
     if(mobile.matches){
      height=h*(innerHeight<=730 ? .75 : .81)
      fx=parseFloat(css.getPropertyValue('--focus'))/100
     }
    }
   }else if(node.classList.contains('land6')&&innerWidth<=760)fx=0
   const width=height*ratio
   Object.assign(canvas.style,{width:width+'px',height:height+'px',left:(w-width)*fx+'px',top:(h-height)*fy+'px'})
   const scale=Math.min(devicePixelRatio,1.65,canvas.dataset.sourceWidth/width,Math.sqrt(1500000/(width*height)))
   canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale))
   gl.viewport(0,0,canvas.width,canvas.height)
   last=-100;animate(performance.now());node.classList.add('live7')
  }).catch(()=>{if(request===ticket)clear()})
 }
 const observer=new MutationObserver(sync)
 for(const n of [document.body,$('#pick'),$('#ready'),dialog])observer.observe(n,{attributes:true,attributeFilter:['data-portrait','data-still','open']})
 observer.observe($('#round'),{childList:true})
 const size=new ResizeObserver(sync)
 for(const n of [$('main'),$('#bust'),$('.model'),$('#round')])size.observe(n)
 canvas.addEventListener('webglcontextlost',clear)
 document.addEventListener('visibilitychange',sync)
 window.addEventListener('resize',sync)
 reduce.addEventListener('change',sync)
 sync()
})()
