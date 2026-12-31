/* Shaders work in display-referred colour, including the two offscreen plates. */
const Light = (() => {
  const common = `
    uniform sampler2D grain;
    uniform float t, openField, focusPx, inspect, sceneMode;
    uniform vec3 lamp, sun;
    float sat(float x){ return clamp(x,0.,1.); }
    float sq(float x){return x*x;}
    float bell(float x){return exp(-x*x);}
    float sceneMark(float id){return 1.-smoothstep(.15,.85,abs(sceneMode-id));}
    float n(vec2 p){return texture2D(grain,(p+.5)/512.).r;}
    float fbm(vec2 p){
      mat2 m=mat2(1.71,1.12,-1.12,1.71);
      float f=.5*n(p); p=m*p;
      f+=.25*n(p); p=m*p;
      f+=.135*n(p); p=m*p;
      return f+.075*n(p)+.04*n(m*p);
    }
    const vec3 ice=vec3(.69,.905,.99), amber=vec3(1.,.675,.309);
    vec3 aerial(vec3 rock, vec3 p){
      vec3 offset=p-cameraPosition;
      float d=length(offset), slope=offset.x/d;
      float heat=bell((slope-sun.x)*4.3);
      float farAir=1.-exp(-.007*max(0.,d-18.));
      vec3 air=mix(vec3(.325,.555,.638),vec3(.93,.68,.432),heat*.95);
      air+=vec3(.179,.166,.126)*smoothstep(70.,200.,d);
      return mix(rock,air,farAir*(1.-openField*.62));
    }
    float peel(vec3 p){
      float depth=smoothstep(-112.,22.,p.z);
      float ridge=.5+.5*sin(p.y*1.7+p.x*.17+p.z*.09);
      float river=.5+.5*sin(p.x*.13+p.z*.11);
      float band=.16+.42*depth+.12*ridge+.08*river;
      float wave=smoothstep(band-.08,band+.14,openField);
      float heightGate=.68+.32*smoothstep(.18,8.2,p.y);
      return wave*heightGate*(.8+.2*river);
    }
  `;

  const screen = `
    varying vec2 uv0;
    varying vec3 ray;
    uniform vec2 extent;
    uniform mat3 basis;
    void main(){
      uv0=uv;
      ray=basis*vec3(position.xy*extent,-1.);
      gl_Position=vec4(position.xy,1.,1.);
    }`;
  const sky = common + `
    varying vec3 ray;
    void main(){
      vec3 dir=normalize(ray);
      float h=max(0.,dir.y), r=length(dir-sun);
      float dusk=bell(r*2.7), rim=exp(-r*9.);
      vec3 col=mix(vec3(.74,.795,.78),vec3(.041,.135,.205),smoothstep(.02,.57,h));
      col=mix(col,vec3(1.,.638,.355),dusk*.82)+vec3(.25,.201,.102)*rim;
      vec2 p=dir.xz/max(.055,h+.045)*vec2(1.9,1.55)+vec2(.008*t,7.);
      float a=fbm(p+fbm(p*1.6)*1.25);
      float b=fbm(p*vec2(4.,8.)+a*3.);
      float stratus=smoothstep(.35,.675,a*.78+b*.22)*smoothstep(.04,.31,h);
      vec3 cloud=mix(vec3(.085,.168,.226),vec3(.64,.444,.344),dusk);
      col=mix(col,cloud,stratus*.79);
      col+=(.5-b)*(.22+.23*dusk)*smoothstep(.09,.31,h);
      col+=vec3(1.,.702,.368)*(.23*bell(10.*r)+.52*bell(23.*r));
      float elephant=sceneMark(1.), moon=sceneMark(2.), terrace=sceneMark(3.), bamboo=sceneMark(4.);
      col+=elephant*vec3(.11,-.025,-.045)*(.25+.75*(1.-h));
      col+=moon*vec3(-.035,.012,.14)*(.32+.68*h);
      col+=terrace*vec3(-.04,.075,-.01)*(.28+.72*h);
      col+=bamboo*vec3(-.015,.055,.035)*(.35+.65*(1.-h));
      col*=1.-max(openField*.71,inspect*.82);
      col=mix(col,vec3(1.,.98,.823),1.-smoothstep(.022,.0238,r));
      gl_FragColor=vec4(col,1.);
    }`;

  const surface = `
    varying vec3 pos,N;
    void main(){
      pos=position; N=normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const karst = common + `
    varying vec3 pos,N;
    void main(){
      if(pos.y<0.) discard;
      vec3 norm=normalize(N);
      vec2 cliff=vec2(pos.x*.81+pos.z*.61,pos.y);
      float mottling=fbm(cliff*.76);
      vec2 veins=vec2(cliff.x+.15*pos.y+.23*mottling,cliff.y*.24);
      float split=fbm(veins*3.2);
      float grit=n(cliff*16.);
      float layer=fbm(vec2(cliff.x*.64,cliff.y*5.+cliff.x*.83+mottling));
      float chalk=smoothstep(.37,.75,split+.29*(layer-.5)+.22*(grit-.5));
      float strata=.5+.5*sin(pos.y*3.7+cliff.x*.72+layer*2.1);
      float weather=smoothstep(.28,.78,fbm(vec2(pos.x*.18+pos.z*.05,pos.y*.82)));
      float fissure=1.-smoothstep(.18,.57,abs(sin(cliff.x*3.4+pos.y*.42+split*2.)));
      float bare=smoothstep(.12,.6,.54-norm.y+mottling-.5)*smoothstep(1.1,8.5,pos.y);
      vec3 rock=mix(vec3(.018,.056,.067),vec3(.079,.163,.163),mottling);
      rock+=bare*chalk*vec3(.25,.273,.28)*(.36+.64*grit);
      rock+=vec3(.12,.16,.157)*strata*weather*bare;
      rock-=vec3(.018,.036,.038)*fissure*(.25+.75*bare);
      float up=dot(norm,normalize(vec3(-.25,.6,-1.)));
      float side=-sign(pos.x)*norm.x;
      rock*=.43+.58*sat(norm.y+.23)+.55*sat(side+.1);
      rock+=vec3(.79,.5,.239)*pow(sat(.69*up+.5*side+.06),2.)*(.25+.75*chalk);
      rock+=vec3(.095,.147,.165)*pow(1.-sat(dot(norm,normalize(cameraPosition-pos))),3.);
      float terraceScene=sceneMark(3.), bambooScene=sceneMark(4.), moonScene=sceneMark(2.);
      rock=mix(rock,rock*vec3(.68,1.18,.78),terraceScene*.45);
      rock=mix(rock,rock*vec3(.72,1.02,.92),bambooScene*.24);
      rock=mix(rock,rock*vec3(.72,.84,1.18),moonScene*.3);
      rock+=terraceScene*vec3(.018,.075,.024)*smoothstep(.28,.8,strata);
      float k=peel(pos);
      if(k>0. && k>.14+.58*mottling+.17*grit) discard;
      rock=aerial(rock,pos);
      rock+=k*mix(ice,amber,chalk)*.19;
      // Keep a dark depth matte in sample view so the back of a hill cannot shine through.
      rock=mix(rock,vec3(.012,.036,.051)+rock*.057,inspect);
      gl_FragColor=vec4(rock,1.);
    }`;

  const brushVertex = common + `
    attribute vec3 brush;
    varying vec4 pigment;
    varying vec3 ellipse;
    void main(){
      float id=brush.y, theta=id*62.832;
      vec3 p=position;
      float scatter=peel(p);
      float lift=scatter*(.08+id*id);
      float spin=.2*t+.27*p.y+.104*p.z;
      float current=.5+.5*sin(p.z*.11+p.x*.21+p.y*.34+t*.18);
      // The broad flow follows contours; individual grains have a tighter spiral and drift.
      p.x+=lift*(6.*sin(spin)+3.5*cos(theta));
      p.y+=lift*(5.+4.8*sin(theta*2.+t*.37)+2.8*cos(.33*p.x));
      p.z+=lift*(7.*cos(spin)+15.*id+4.*sin(theta));
      p+=scatter*vec3(1.8*current-0.7, .35+1.2*current, -2.4+1.5*current);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      float d=-mv.z;
      float dia=brush.x*focusPx/max(1.,d);
      float front=dot(normal,normalize(cameraPosition-position));
      float side=-sign(position.x)*normal.x;
      float rim=pow(sat(1.-abs(front)),3.);
      float value=.29+.75*id+.28*side+.26*normal.y;
      float tree=min(1.,brush.z);
      vec3 col=mix(vec3(.051,.114,.133),vec3(.053,.133,.123),tree)*value;
      col+=smoothstep(.62,1.,id)*vec3(.189,.204,.2)*(1.-tree);
      float moonScene=sceneMark(2.), terraceScene=sceneMark(3.), bambooScene=sceneMark(4.);
      col+=moonScene*vec3(.16,.2,.31)*(.2+.45*id);
      col=mix(col,col*vec3(.72,1.16,.82),terraceScene*.22);
      col=mix(col,col*vec3(.7,1.08,.92),bambooScene*.2);
      float gold=smoothstep(-.46,.86,side+.35*sin(position.y*.7));
      vec3 metal=mix(ice,amber,gold);
      float spark=step(.94,id);
      col+=metal*rim*(.09+.13*gold+.54*spark);
      col=aerial(col,p);
      float flare=spark*pow(.5+.5*sin(p.y*.82+theta*1.6+t*1.4+p.x*.18),3.);
      col+=metal*flare*(.53+.66*rim)*(.55+.45*gold);
      float gleam=.31+.55*pow(id,3.)+.32*rim;
      col=mix(col,metal*gleam*(.78+.22*sin(t*2.+theta)),scatter);
      float alpha=mix(.81,.4+spark*.53,scatter)*smoothstep(-.3,.15,front+scatter);
      float sampleLight=(.31+.8*sq(id)+.62*rim)*(.76+.24*side);
      col=mix(col,metal*sampleLight,inspect*(1.-scatter));
      alpha=mix(alpha,.88,inspect);
      pigment=vec4(col,alpha);
      float angle=mix(1.24+.32*sin(theta),.68*cos(spin)+.12*sin(theta),max(scatter,tree));
      ellipse=vec3(cos(angle),sin(angle),mix(2.42,1.21,tree)+scatter*.84);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(mix(dia*mix(.86,.29,spark),max(2.2,dia*.29),scatter),1.6,52.);
      gl_PointSize=mix(gl_PointSize,clamp(dia*.36,2.4,8.),inspect*(1.-scatter));
      if(p.y<0. || d<.3) gl_Position=vec4(2.,2.,2.,1.);
    }`;

  // Two families of grain describe a twisting net. Each row moves independently in depth.
  const threadVertex = common + `
    varying vec4 pigment;
    varying vec3 ellipse;
    void main(){
      float u=position.x, row=position.y, salt=position.z;
      float strand=fract(row*2.), gold=step(.5,row);
      float phase=3.141593*(1.9*u+.34*strand+.24*sin(u*6.)+.116*t+gold);
      float s=sin(phase), c=cos(phase);
      float fuzz=pow(salt,5.)*sin(u*1931.+row*67.);
      vec3 p=vec3((u-.5)*61., 5.2+4.4*s+strand*2.7+fuzz*2., -23.+11.*c-strand*9.);
      p.y+=1.2*sin(9.*u+t*.75)+.035*sin(u*422.);
      p.x+=.6*fuzz;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      float power=smoothstep(.22,1.,openField)*(.23+.77*sq(cos(strand*12.+u*4.2+t)));
      vec3 silk=mix(vec3(.32,.68,.91),vec3(1.,.51,.123),gold);
      float opacity=.19+.57*pow(salt,7.);
      pigment=vec4(silk,power*opacity);
      float angle=-.49*c;
      ellipse=vec3(cos(angle),sin(angle),1.28);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp((.143+.16*salt)*focusPx/(-mv.z),1.65,7.);
    }`;
  const brushFragment = `
    varying vec4 pigment;
    varying vec3 ellipse;
    void main(){
      vec2 q=gl_PointCoord*2.-1.;
      q=mat2(ellipse.x,-ellipse.y,ellipse.y,ellipse.x)*q;
      q.y*=ellipse.z;
      float a=exp(-3.85*dot(q,q));
      gl_FragColor=vec4(pigment.rgb,a*pigment.a);
    }`;

  const dust = common + `
    attribute vec3 brush;
    varying vec4 pigment;
    varying vec3 ellipse;
    void main(){
      float q=brush.y*43., phase=t*.54+q;
      vec3 p=position;
      p+=vec3(.7*cos(phase),.22*sin(phase),.3*sin(phase*1.3));
      p.y=abs(p.y)+openField*(1.+8.*brush.z);
      p.z+=openField*(15.+8.*cos(phase*.54));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      float d=-mv.z;
      vec3 metal=mix(ice,amber,step(.44,brush.z));
      pigment=vec4(metal,(.18+.82*sq(.5+.5*cos(phase*2.35)))*(.61+openField)*smoothstep(.7,5.,d));
      ellipse=vec3(1.,0.,1.16);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(focusPx*brush.x/max(d,1.),1.5,8.)*(1.+openField);
    }`;

  const boatVertex = `
    attribute vec3 dye;
    uniform float t;
    varying vec3 pigment,pos,N;
    void main(){
      vec3 local=position;
      float person=smoothstep(-1.04,-.78,local.x)*(1.-smoothstep(.22,.48,local.x))
        *smoothstep(.64,1.06,local.y);
      float breath=sin(t*2.15+local.x*2.4)*.014;
      float lean=(.018*sin(t*1.18)+.006*sin(t*3.17))*person;
      vec2 q=local.xy-vec2(-.25,.64);
      float co=cos(lean), si=sin(lean);
      q=mat2(co,-si,si,co)*q;
      local.xy=q+vec2(-.25,.64);
      local.x+=breath*person;
      local.z+=person*.018*sin(t*1.18+local.y*1.4);
      pos=(modelMatrix*vec4(local,1.)).xyz;
      N=mat3(modelMatrix)*normal;
      pigment=dye;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`;
  const boatFragment = common + `
    varying vec3 pigment,pos,N;
    void main(){
      if(pos.y<0.) discard;
      vec3 norm=normalize(N), l=lamp-pos;
      float back=pow(1.-abs(dot(normalize(cameraPosition-pos),norm)),3.);
      float grainy=.85+.3*n(pos.xy*98.);
      float flame=.86+.14*sin(t*15.+pos.y*21.);
      vec3 color=pigment*(.39+.32*norm.y+.14*norm.x)*grainy;
      color+=vec3(.98,.48,.123)*(.08+.45*max(0.,dot(norm,normalize(l))))*flame/(.59+dot(l,l)*1.8);
      color+=back*vec3(.82,.56,.27)*sat(norm.y+.3)*.65;
      gl_FragColor=vec4(pigment.r>1.?pigment:color,1.);
    }`;

  const reedVertex = `
    attribute vec3 reed;
    uniform float t;
    varying float age;
    void main(){
      vec3 p=position;
      float tip=smoothstep(.02,reed.y,max(0.,position.y));
      float sway=sin(t*1.15+reed.x+position.z*.08)+.35*sin(t*.63+reed.x*1.7);
      p.x+=sway*.12*tip*tip;
      p.z+=cos(t*.86+reed.x)*.045*tip;
      age=tip;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`;
  const reedFragment = common + `
    varying float age;
    void main(){
      vec3 c=mix(vec3(.038,.122,.108),vec3(.36,.48,.26),age);
      float alpha=(.18+.42*age)*smoothstep(.01,.18,age);
      gl_FragColor=vec4(c,alpha);
    }`;

  const bambooFragment = common + `
    varying float age;
    void main(){
      vec3 c=mix(vec3(.024,.115,.067),vec3(.36,.62,.27),age);
      float alpha=(.2+.5*age)*smoothstep(.01,.18,age)*sceneMark(4.);
      gl_FragColor=vec4(c,alpha);
    }`;

  const terraceVertex = `
    attribute vec3 terrace;
    uniform float t;
    varying float lift;
    void main(){
      vec3 p=position;
      lift=terrace.y;
      p.z+=sin(t*.21+terrace.x+p.x*.04)*.035;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`;
  const terraceFragment = common + `
    varying float lift;
    void main(){
      vec3 c=mix(vec3(.56,.37,.16),vec3(.61,.82,.4),smoothstep(.2,3.8,lift));
      gl_FragColor=vec4(c,.24+.4*smoothstep(.2,3.8,lift)*sceneMark(3.));
    }`;

  const landmarkVertex = `
    varying vec3 pos,N;
    void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      N=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const landmarkFragment = common + `
    varying vec3 pos,N;
    void main(){
      vec3 norm=normalize(N);
      float grit=n(pos.xz*7.5);
      float stria=.5+.5*sin(pos.x*.78+pos.z*.38+fbm(pos.xy*.7)*3.);
      vec3 rock=mix(vec3(.028,.062,.062),vec3(.13,.205,.184),grit);
      rock+=vec3(.17,.19,.16)*stria*smoothstep(.12,.68,1.-abs(norm.y));
      rock+=vec3(.78,.48,.24)*pow(sat(dot(norm,normalize(vec3(-.25,.6,-1.)))),2.)*.26;
      rock=aerial(rock,pos);
      float k=peel(pos);
      if(k>.62) discard;
      gl_FragColor=vec4(rock,1.);
    }`;

  const finish = common + `
    uniform sampler2D image, mirror, depth;
    uniform vec3 hull, eye, pole, boatAxis, boatSide;
    uniform vec2 lampUV, extent, limits;
    varying vec2 uv0;
    varying vec3 ray;
    vec3 river(vec3 dir, vec3 p, float distanceToWater){
      vec2 xz=p.xz;
      float t0=t*.49;
      float range=smoothstep(4.,65.,distanceToWater);
      vec2 a=xz*vec2(.56,2.4);
      float swell=n(a+vec2(.24,-.32)*t0)-.5;
      float wave=n(2.7*a+vec2(.21,.56)*t0+swell*1.9)-.5;
      float chop=n(xz*vec2(5.,29.)+wave*1.24-vec2(.51,.91)*t0)-.5;
      float facets=n(xz*vec2(10.,82.)+swell*6.+t0)-.5;
      float thread=n(xz*vec2(1.8,11.)-vec2(.08,.29)*t0)-.5;
      vec2 rel=xz-hull.xz;
      float radius=length(rel*vec2(.74,1.));
      float fromPole=length(xz-pole.xz);
      float rings=sin(fromPole*22.-t*3.1)*bell((fromPole-.51)*1.12);
      float ripples=sin(radius*14.-t*3.)*bell((radius-3.1)*.52)+rings;
      float slope=.44*swell+.6*wave+.47*chop+.39*facets+.12*ripples+.08*thread;
      vec2 shift=vec2(.006*(chop+wave),.057*slope)*(1.-range*.8);
      vec2 uv=vec2(uv0.x,1.-uv0.y)+shift;
      vec3 ref=texture2D(mirror,uv).rgb;
      float falloff=smoothstep(.05,.46,-dir.y);
      vec3 col=ref*(.92-.43*falloff)*vec3(.89,.945,.98)+vec3(.0,.038,.053);
      float moonScene=sceneMark(2.), terraceScene=sceneMark(3.), bambooScene=sceneMark(4.);
      col*=mix(vec3(1.),vec3(.72,.82,1.08),moonScene*.42);
      col+=terraceScene*vec3(.006,.036,.012)*(1.-falloff);
      col+=bambooScene*vec3(.0,.025,.02)*(1.-falloff);
      vec3 boatRel=vec3(p.x-hull.x,0.,p.z-hull.z);
      float along=dot(boatRel,boatAxis);
      float across=dot(boatRel,boatSide);
      float hullEcho=bell(along*.31)*bell(across*2.4);
      float wake=bell((across+.24*sin(along*1.55+t*.8))*2.35)*bell((along+2.7)*.14);
      float lanternPool=bell(length(xz-lamp.xz)*.24);
      col=mix(col,col*vec3(.5,.68,.7)+amber*.035,hullEcho*(.13+.07*sin(t+along*5.)));
      col+=ice*max(0.,wake-.34)*.026;
      col+=amber*lanternPool*(.018+.04*smoothstep(.08,.45,abs(slope)));
      float vertical=dir.y+sun.y;
      float trail=bell((dir.x-sun.x+wave*.061)*mix(13.,6.,falloff));
      float flash=bell(10.*(vertical+slope*(.32+.54*falloff)));
      col+=amber*trail*(.15+.18*flash)*(.67+wave);
      col+=vec3(1.,.83,.514)*sq(flash)*trail*(.27+2.4*smoothstep(.02,.32,chop+facets));
      float silver=bell((dir.x-.246+.15*swell)*5.3);
      col+=ice*(.027+.17*silver)*(.33+wave+.42*chop);
      col+=ice*(.22+.78*silver)*smoothstep(.37,.56,abs(slope))*(.45+facets)*.92;
      col+=ice*max(0.,thread)*silver*.08;
      float lampX=lampUV.x-uv0.x+.032*wave/extent.x;
      float reflection=bell(lampX*extent.x*65.)*bell((distanceToWater-length(lamp-eye)+3.)*.194);
      col+=vec3(1.,.444,.09)*reflection*(.27+1.12*smoothstep(.02,.37,slope));
      col+=mix(ice,amber,trail)*pow(sat(ripples+.54*wave),5.)*.2;
      col*=1.-.44*bell(rel.y*1.32)*bell(rel.x*.35);
      return col;
    }
    void main(){
      vec3 dir=normalize(ray);
      float z=texture2D(depth,uv0).r;
      float distanceToScene=limits.x*limits.y/(limits.y-z*(limits.y-limits.x));
      float water=eye.y/max(.0001,-ray.y);
      bool wet=water<distanceToScene;
      vec3 pos=eye+ray*min(water,distanceToScene);
      vec3 col=wet ? river(dir,pos,water) : texture2D(image,uv0).rgb;
      float distanceToSun=length(dir-sun);
      float heat=bell((dir.x-sun.x)*4.5);
      // Layers of mist sit at different elevations and distances, not on the lens.
      for(int i=0;i<3;i++){
        float d=29.+float(i)*26.+eye.z;
        vec3 q=eye+ray*(d/max(.01,-ray.z));
        float visible=smoothstep(.62,1.04,(eye.z-pos.z)/d);
        float cloud=fbm(q.xy*vec2(.067,.385)+vec2(.028*t+7.13*float(i),float(i)*3.1));
        float haze=bell((q.y-.95-float(i)*.45+(cloud-.5)*5.)/(1.13+float(i)*.77));
        float density=haze*visible*(.19+.44*cloud)*(1.-.57*max(openField,inspect));
        vec3 fog=mix(vec3(.405,.621,.69),vec3(.974,.75,.516),heat);
        col=mix(col,fog,density);
      }
      float shaftX=(dir.x-sun.x)/(1.1+dir.y);
      float rays=n(vec2(shaftX*52.+t*.035,.1))*n(vec2(shaftX*107.,.42));
      float bloom=bell(distanceToSun*6.);
      col+=vec3(1.,.583,.225)*(.37*bloom+.18*rays*heat)*(wet ? .21 : 1.)*(1.-.5*max(openField,inspect));
      vec2 delta=(uv0-lampUV)*extent*2.;
      float r=length(delta)*length(lamp-eye);
      col+=vec3(1.,.447,.096)*(.62*exp(-r*2.)+.89*exp(-r*6.));
      col+=vec3(.88,.32,.06)*bell(delta.y*630.)*bell(delta.x*24.)*.2;
      float vignette=dot(uv0-.5,uv0-.5);
      col*=1.064-vignette*.75;
      col+=vec3(.005,.011,.018);
      col+=.026*(n(gl_FragCoord.xy+floor(t*19.)*vec2(17.,31.))-.5);
      gl_FragColor=vec4(col,1.);
    }`;
  return {
    screen, sky, surface, karst, brushVertex, brushFragment, threadVertex, dust,
    boatVertex, boatFragment, reedVertex, reedFragment, bambooFragment,
    terraceVertex, terraceFragment, landmarkVertex, landmarkFragment, finish
  };
})();
