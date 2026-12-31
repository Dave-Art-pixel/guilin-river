(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const canvas = $('#river'), status = $('#status'), footer = $('footer');
  const play = $('#play'), seek = $('#seek'), screen = $('#screen'), points = $('#points');
  const chapters = [...document.querySelectorAll('nav button')];
  const sceneButtons = [...document.querySelectorAll('#scenes button')];
  const scenes = [
    {title:'漓江浮光', subtitle:'漓江烟雨', at:0, motion:1, shot:{x:0,y:4.04,z:24,yaw:0,pitch:.047,span:.445}},
    {title:'象鼻山影', subtitle:'象鼻山 · 漓水东望', at:10, motion:.16, shot:{x:0,y:4.45,z:24,yaw:0,pitch:.035,span:.52}},
    {title:'月洞山色', subtitle:'阳朔月亮山 · 暮色入环', at:10, motion:.12, shot:{x:0,y:4.8,z:25,yaw:0,pitch:.028,span:.5}},
    {title:'金阶入云', subtitle:'龙脊梯田 · 层层见天光', at:0, motion:.1, shot:{x:0,y:5.45,z:26,yaw:0,pitch:.018,span:.48}},
    {title:'竹影过水', subtitle:'遇龙河 · 竹筏入幽篁', at:10, motion:.28, shot:{x:1.1,y:4.15,z:23,yaw:-.035,pitch:.04,span:.48}}
  ];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  function ease(a,b,t) {
    const x = clamp((t-a)/(b-a),0,1);
    return x*x*(3-2*x);
  }
  let time = 0, loopOffset = 0, playing = !reduced, frame = 0, dirty = true, currentScene = 0;
  let applyScene = () => {};
  const home = () => ({yaw:0, rise:0, zoom:1});
  const view = home(), target = home();
  view.inspect = target.inspect = 0;

  function preview(message) {
    cancelAnimationFrame(frame);
    canvas.style.opacity = 0;
    canvas.hidden = true;
    footer.hidden = true;
    status.hidden = false;
    status.textContent = `静帧预览 · ${message}`;
  }

  function build() {
    const T = THREE;
    const gl = canvas.getContext('webgl2',{alpha:false, antialias:false, powerPreference:'high-performance'});
    if (!gl) return preview('需要 WebGL 2');
    const renderer = new T.WebGLRenderer({canvas,context:gl,alpha:false});
    const deviceMemory = Number(navigator.deviceMemory) || 4;
    const cores = Number(navigator.hardwareConcurrency) || 4;
    const quietHardware = reduced || deviceMemory <= 2 || cores <= 2;
    let badShader = false;
    renderer.debug.onShaderError = (ctx,program,vs,fs) => {
      badShader = true;
      console.error(ctx.getProgramInfoLog(program),ctx.getShaderInfoLog(vs),ctx.getShaderInfoLog(fs));
    };
    const land = new T.Scene(), film = new T.Scene();
    const camera = new T.PerspectiveCamera(48,1,.12,360);
    const plate = new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
    const reflection = new T.WebGLRenderTarget(1,1);
    const u = {};
    const values = {
      grain:Valley.grain(), t:0, openField:0, focusPx:1, inspect:0, sceneMode:0,
      eye:new T.Vector3(), lamp:new T.Vector3(), hull:new T.Vector3(), pole:new T.Vector3(),
      boatAxis:new T.Vector3(1,0,0), boatSide:new T.Vector3(0,0,1), lampUV:new T.Vector2(),
      sun:new T.Vector3(-.085,.152,-1).normalize(), basis:new T.Matrix3(),
      limits:new T.Vector2(camera.near,camera.far), extent:new T.Vector2(),
      image:plate.texture, mirror:reflection.texture, depth:plate.depthTexture
    };
    for (const [key,value] of Object.entries(values)) u[key]={value};
    const mat = (vertexShader,fragmentShader,props={}) => new T.ShaderMaterial({
      uniforms:u, vertexShader, fragmentShader,...props
    });
    const quad = new T.PlaneGeometry(2,2);
    const sky = new T.Mesh(quad,mat(Light.screen,Light.sky,{depthWrite:false,depthTest:false}));
    sky.renderOrder=-1;
    sky.frustumCulled=false;
    const {stone,splats} = Valley.landscape();
    const mountain = new T.Mesh(stone,mat(Light.surface,Light.karst));
    const cloud = new T.Points(splats,mat(Light.brushVertex,Light.brushFragment,{transparent:true,depthWrite:false}));
    const grove = new T.Points(Valley.thickets(stone),cloud.material);
    grove.renderOrder=1;
    const silk = new T.Points(Valley.threads(),mat(Light.threadVertex,Light.brushFragment,{
      transparent:true,depthWrite:false,blending:T.AdditiveBlending
    }));
    silk.frustumCulled=false;
    silk.renderOrder=3;
    const motes = new T.Points(Valley.motes(),mat(Light.dust,Light.brushFragment,{
      transparent:true,depthWrite:false,blending:T.AdditiveBlending
    }));
    motes.renderOrder=2;
    const reeds = new T.LineSegments(Valley.reedbed(),mat(Light.reedVertex,Light.reedFragment,{
      transparent:true,depthWrite:false
    }));
    reeds.frustumCulled=false;
    reeds.renderOrder=4;
    const bamboo = new T.LineSegments(Valley.bambooGrove(),mat(Light.reedVertex,Light.bambooFragment,{
      transparent:true,depthWrite:false
    }));
    bamboo.frustumCulled=false;
    bamboo.renderOrder=4;
    const terrace = new T.Mesh(Valley.terraces(),mat(Light.terraceVertex,Light.terraceFragment,{
      transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide
    }));
    terrace.frustumCulled=false;
    terrace.renderOrder=4;
    const elephant = new T.Mesh(Valley.elephantArch(),mat(Light.landmarkVertex,Light.landmarkFragment));
    const moon = new T.Mesh(Valley.moonMountain(),elephant.material);
    elephant.renderOrder=1;
    moon.renderOrder=1;
    const boat = new T.Mesh(Valley.raft(),mat(Light.boatVertex,Light.boatFragment,{side:T.DoubleSide}));
    land.add(sky,mountain,cloud,grove,silk,boat,motes,reeds,bamboo,terrace,elephant,moon);
    const resolve = new T.Mesh(quad,mat(Light.screen,Light.finish,{depthWrite:false,depthTest:false}));
    resolve.frustumCulled=false;
    film.add(resolve);
    const projected = new T.Vector3();
    function resize() {
      const {clientWidth:w,clientHeight:h} = canvas;
      if (!w || !h) return;
      const budget = w < 700
        ? (quietHardware ? 980000 : 1450000)
        : (quietHardware ? 1750000 : 2350000);
      const cap = w < 700
        ? (quietHardware ? 1.45 : 1.8)
        : (quietHardware ? 1.65 : 2);
      const ratio = Math.min(devicePixelRatio,cap,Math.sqrt(budget/(w*h)));
      renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
      camera.aspect=w/h;
      plate.setSize(canvas.width,canvas.height);
      reflection.setSize(Math.ceil(canvas.width*.69),Math.ceil(canvas.height*.69));
      document.documentElement.dataset.quality=quietHardware?'balanced':'cinematic';
      dirty=true;
    }
    addEventListener('resize',resize);
    resize();

    const title = $('#title'), subtitle = $('#subtitle');
    const focal = [elephant,moon,terrace,bamboo];
    function selectScene(index) {
      currentScene=(index+scenes.length)%scenes.length;
      const config=scenes[currentScene];
      u.sceneMode.value=currentScene;
      title.firstChild.nodeValue=config.title;
      subtitle.textContent=config.subtitle;
      sceneButtons.forEach(button=>{
        if(+button.dataset.scene===currentScene) button.setAttribute('aria-current','true');
        else button.removeAttribute('aria-current');
      });
      elephant.visible=currentScene===1;
      moon.visible=currentScene===2;
      terrace.visible=currentScene===3;
      bamboo.visible=currentScene===4;
      boat.visible=currentScene===0 || currentScene===4;
      reeds.visible=currentScene!==3;
      focal.forEach(object=>object.visible=object===focal[currentScene-1]);
      document.documentElement.dataset.scene=currentScene;
      dirty=true;
    }
    applyScene=selectScene;
    selectScene(currentScene);

    function draw(t) {
      const config=scenes[currentScene];
      const phase=t*Math.PI/15;
      const pass=(1-Math.cos(phase))*.5;
      const portrait=1-ease(.5,1.35,camera.aspect);
      const approach=pass*(1-.39*portrait);
      const burst=ease(18.6,22.9,t)*(1-ease(23.6,28.6,t));
      const motion=config.motion;
      // The dolly loops but fog, glints and wave phase continue flowing across the join.
      u.t.value=t+loopOffset;
      u.inspect.value=view.inspect;
      u.openField.value=burst*(currentScene===0 ? 1 : currentScene===3 ? .22 : .1);
      silk.visible=currentScene===0 && burst>.22;
      const x=config.shot.x+motion*(-1.52*Math.sin(phase)+.6*pass);
      const y=config.shot.y-motion*1.96*approach+burst*(currentScene===0?.97:.12);
      const z=config.shot.z-motion*13.25*approach;
      const yaw=view.yaw+config.shot.yaw+motion*(-.074*pass-.066*portrait+.049*pass*portrait);
      const short=1-ease(380,620,innerHeight);
      const pitch=config.shot.pitch-motion*.022*pass+.021*portrait-view.rise*.053-
        (currentScene===0?.071:0)*burst-.036*short;
      const roll=.004*Math.sin(t*.41)*(1-.65*portrait);
      const eye=values.eye.set(x+view.yaw*24,Math.max(.67,y+view.rise*3.1),z);
      const span=(config.shot.span+.26*portrait*motion)*view.zoom;
      camera.fov=2*Math.atan(span)*180/Math.PI;
      camera.updateProjectionMatrix();
      values.extent.set(span*camera.aspect,span);
      boat.position.set(3.21+.53*Math.cos(phase)-1.12*portrait,.02+.018*Math.sin(phase*9),.24*Math.sin(phase));
      boat.rotation.set(.013*Math.sin(phase*6)+.004*Math.sin(t*2.15),.32+.094*Math.sin(phase),.006*Math.sin(phase*9));
      boat.updateMatrixWorld();
      values.hull.copy(boat.position);
      values.lamp.copy(Valley.lantern).applyMatrix4(boat.matrixWorld);
      values.pole.copy(Valley.pole).applyMatrix4(boat.matrixWorld);
      values.boatAxis.set(1,0,0).applyQuaternion(boat.quaternion).normalize();
      values.boatSide.set(0,0,1).applyQuaternion(boat.quaternion).normalize();

      // Mirror the eye, not a finished frame: the underside of the raft and banks have their own parallax.
      for (const sign of [-1,1]) {
        const buffer=sign<0 ? reflection : plate;
        camera.position.set(eye.x,eye.y*sign,eye.z);
        camera.rotation.set(pitch*sign,yaw,roll*sign,'YXZ');
        camera.updateMatrixWorld();
        values.basis.setFromMatrix4(camera.matrixWorld);
        u.focusPx.value=buffer.height/(2*span);
        renderer.setRenderTarget(buffer);
        renderer.render(land,camera);
      }
      projected.copy(values.lamp).project(camera);
      values.lampUV.set(.5+.5*projected.x,.5+.5*projected.y);
      renderer.setRenderTarget(null);
      renderer.render(film,camera);
      if (badShader) throw Error('Shader compilation failed');
    }
    draw(time);
    canvas.style.opacity=1;
    status.hidden=true;
    footer.hidden=false;
    document.documentElement.dataset.splats=splats.attributes.position.count+grove.geometry.attributes.position.count;
    return draw;
  }

  function label(button,text,icon) {
    button.dataset.tip=text;
    button.setAttribute('aria-label',text);
    button.querySelector('use').setAttribute('href',`#${icon}`);
  }
  function setPlay(on) {
    playing=on;
    label(play,on?'暂停':'播放',on?'pause':'start');
  }
  let lastSecond=-1;
  function sync() {
    seek.value=time;
    seek.parentElement.style.setProperty('--progress', `${100*time/30}%`);
    if(lastSecond===Math.floor(time)) return;
    lastSecond=Math.floor(time);
    const clock='00:'+String(lastSecond).padStart(2,'0');
    $('#now').textContent=clock;
    seek.setAttribute('aria-valuetext',clock);
    for(const button of chapters) {
      const selected=+button.dataset.at===Math.min(20,Math.floor(time/10)*10);
      if(selected) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
  }
  function jump(at) { time=clamp(at,0,30); dirty=true; sync(); }
  function reset() { Object.assign(target,home()); }
  function controls() {
    play.onclick=()=>setPlay(!playing);
    points.onclick=()=>{
      target.inspect=1-target.inspect;
      points.setAttribute('aria-pressed',String(!!target.inspect));
      points.dataset.tip=target.inspect?'返回山水':'点云观察';
    };
    $('#reset').onclick=reset;
    canvas.ondblclick=reset;
    screen.hidden=!document.fullscreenEnabled;
    screen.onclick=async()=>{
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    };
    document.onfullscreenchange=()=>{
      const full=!!document.fullscreenElement;
      label(screen,full?'退出全屏':'全屏',full?'shrink':'expand');
    };
    for(const button of chapters) button.onclick=()=>{reset(); jump(+button.dataset.at);};
    for(const button of sceneButtons) button.onclick=()=>{
      reset();
      applyScene(+button.dataset.scene);
      jump(scenes[+button.dataset.scene].at);
      setPlay(false);
    };
    seek.oninput=()=>{setPlay(false);jump(+seek.value);};
    const hands = new Map();
    const gap=()=>{
      const [a,b]=hands.values();
      return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
    };
    canvas.onpointerdown=e=>{
      canvas.setPointerCapture(e.pointerId);
      hands.set(e.pointerId,e);
    };
    canvas.onpointermove=e=>{
      const prev=hands.get(e.pointerId);
      if(!prev) return;
      if(hands.size===1) {
        target.yaw=clamp(target.yaw+(e.x-prev.x)/innerWidth*.65,-.31,.31);
        target.rise=clamp(target.rise-(e.y-prev.y)/innerHeight*2.6,-.46,1.45);
        hands.set(e.pointerId,e);
      } else {
        const before=gap();
        hands.set(e.pointerId,e);
        target.zoom=clamp(target.zoom*before/gap(),.63,1.37);
      }
    };
    canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>hands.delete(e.pointerId);
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      target.zoom=clamp(target.zoom*Math.exp(e.deltaY*.00082),.63,1.37);
    },{passive:false});
    addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey) return;
      if(e.code==='Space' && e.target.tagName!=='BUTTON') { e.preventDefault(); setPlay(!playing); }
      if(e.code==='KeyR') reset();
      if(e.code==='KeyP' && !e.repeat) points.click();
      if(/^Digit[1-5]$/.test(e.code) && !e.repeat) {
        const index=+e.code.slice(-1)-1;
        applyScene(index);
        setPlay(false);
        jump(scenes[index].at);
      }
      if(e.target!==seek && ['ArrowLeft','ArrowRight'].includes(e.code)) {
        setPlay(false); jump(time+(e.code==='ArrowRight'?1:-1));
      }
    });
    setPlay(playing);
    sync();
  }
  function start() {
    const draw=build();
    if(!draw) return;
    controls();
    let previous=performance.now();
    document.addEventListener('visibilitychange',()=>{previous=performance.now();});
    function animate(now) {
      const dt=clamp((now-previous)/1000,0,.15);
      previous=now;
      if(playing) {
        time+=dt;
        if(time>=30) {time-=30;loopOffset+=30;}
        dirty=true;
        sync();
      }
      for(const key in target) {
        const delta=target[key]-view[key];
        if(!delta) continue;
        view[key]=Math.abs(delta)<.0001 || reduced ? target[key] : view[key]+delta*(1-Math.exp(-dt*12));
        dirty=true;
      }
      if(dirty) { draw(time); dirty=false; }
      frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    preview('图形上下文已中断');
  });
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  try { start(); }
  catch(error) { console.error(error); preview('实时渲染未能启动'); }
})();
