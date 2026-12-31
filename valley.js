/* Original terrain, vegetation and bamboo raft. Units are approximately metres. */
const Valley = (() => {
  const T = THREE;
  const tau = 2 * Math.PI;
  const {sin, cos, pow, max, floor} = Math;
  let seed = 121721;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const signed = () => random() * 2 - 1;
  const field = Float32Array.from({length: 256 * 256}, signed);
  const sample = (x,y) => field[(x & 255) + ((y & 255) << 8)];
  function noise(x,y) {
    const i = floor(x), j = floor(y);
    let a = x-i, b = y-j;
    a *= a*(3-2*a); b *= b*(3-2*b);
    return (1-b)*((1-a)*sample(i,j)+a*sample(i+1,j)) + b*((1-a)*sample(i,j+1)+a*sample(i+1,j+1));
  }

  function grain() {
    const tex = new T.DataTexture(Uint8Array.from({length: 512*512*4}, () => random()*256), 512, 512);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  // x, z, half width, height, summit lean, shoulder exponent. Negative z is upriver.
  const cliffs = [
    [-39,4,14,24,2,.48], [-28,-7,11,18,-2,.54], [-35,-15,12,23,1,.4],
    [-25,-33,11,21,-1,.48], [-18,-41,7,17,1,.34], [-31,-38,11,18,0,.62],
    [-14,-61,7,15,1,.45], [-22,-65,9,24,-1,.42], [-34,-69,12,26,2,.52],
    [35,7,12,24,1,.49], [29,-5,13,16,1,.48], [31,-21,10,20,1,.57],
    [24,-29,10,25,-2,.34], [17,-37,8,18,-1,.61], [37,-42,15,28,-1,.53],
    [10,-59,8,14,-1,.45], [16,-58,7,25,-1,.48], [23,-60,9,21,1,.44],
    [3,-79,8,14,1,.52], [9,-83,9,21,0,.39], [-11,-86,12,11,1,.63],
    [-24,-98,11,25,0,.55], [-14,-103,10,16,2,.53], [11,-111,12,26,3,.6],
    // Low spurs reach around the bend, leaving a narrow gap in the middle.
    [-18,-19,11,3.4,-4,.59], [-16,-40,13,3.3,-4,.65], [21,-16,10,3.6,4,.53],
    [21,-38,11,5,3,.56], [11,-64,12,4,4,.61], [-16,-71,12,4,-4,.6]
  ];

  function landscape() {
    const xyz = [], faces = [], dots = [], sizes = [], normals = [];
    const peaks = [...cliffs];
    for (let layer = 0; layer < 3; layer++) {
      for (let i = -10; i <= 10; i++) {
        const x = i * 14 + signed()*5, z = -96 - layer*36 + signed()*9;
        if (layer === 0 && Math.abs(x) < 27) continue;
        const pass = Math.exp(-(((x+14)/17)**2));
        peaks.push([x, z, 10+random()*11, (19+random()*22)*(1-.55*pass), signed()*5, .34+random()*.35]);
      }
    }
    for (const [cx,cz,r,h,lean,shape] of peaks) {
      const base = xyz.length/3, bank = h < 8, near = cz > -70;
      const cols = near ? 108 : 48, rows = near ? (bank ? 22 : 61) : 32;
      const phase = random()*75, rz = r*(.73+.43*random());
      // Each ring has a different flank, fluting and crown. Rings close tightly at the summit.
      for (let j = 0; j <= rows; j++) {
        const ratio=j/rows, v=ratio*(1.46-.46*ratio), mid=v*(1-v);
        const width = pow(1-v**(bank ? 1.4 : 2.55),shape) * (1-(bank ? .22 : .34)*v + .14*cos(v*5.7+phase)*mid*4);
        const shift = lean*v + noise(phase,v*3)*r*mid*.57;
        for (let i = 0; i < cols; i++) {
          const angle = tau*i/cols, a = cos(angle), b = sin(angle);
          const u = a*2.7 + b*1.6 + phase, w = b*2.1-a*1.6+phase*2;
          const ridge = .14*noise(u+v,w+v*1.6) + .07*noise(u*2.5+v*2,w*2.5+v*3)
                      + .04*noise(u*5,w*5+v*6) + .023*noise(u*12+v*5,w*12+v*15);
          const rad = width*(1+ridge+.018*signed());
          const x = cx + shift + a*r*rad, z = cz + b*rz*rad + mid*lean;
          const y = -.64+(h+.64)*v + v*(noise(x*.47,z*.5)*.51 + noise(x*1.5,z*1.2)*.24);
          xyz.push(x,y,z);
          if (j === rows) continue;
          const k = base + j*cols + i, l = base + j*cols + (i+1)%cols;
          faces.push(k,k+cols,l, l,k+cols,l+cols);
        }
      }
    }
    const stone = new T.BufferGeometry();
    stone.setAttribute('position', new T.Float32BufferAttribute(xyz,3));
    stone.setIndex(faces);
    stone.computeVertexNormals();
    const n = stone.attributes.normal.array;
    // Stratified sampling keeps the ridge legible when the rock matrix dissolves.
    for (let f = 0; f < faces.length; f += 3) {
      const i = faces[f]*3, j = faces[f+1]*3, k = faces[f+2]*3;
      const far = xyz[i+2] < -78;
      if (n[i+2] < -.46 || (far && random() < .72)) continue;
      const bank = xyz[i+1]<4.6 && !far;
      const count = bank || (!far && n[i+1]<.28 && xyz[i+2]>-46) ? 2 : 1;
      for (let s = 0; s < count; s++) {
        const root = Math.sqrt((s+random())/count), a = 1-root, b = random()*root, c = root-b;
        const tree = (bank || n[i+1]>.32) && random()<.72;
        const lift = tree ? random()*.44 : .02+random()*.145;
        for (let axis = 0; axis < 3; axis++) {
          const normal = a*n[i+axis]+b*n[j+axis]+c*n[k+axis];
          dots.push(a*xyz[i+axis]+b*xyz[j+axis]+c*xyz[k+axis]+lift*normal + (tree && axis===1 ? random()*.28 : 0));
          normals.push(normal);
        }
        sizes.push((far ? 1.4 : tree ? .62 : .52)*(.38+random()), random(), tree ? 1 : 0);
      }
    }
    const splats = new T.BufferGeometry();
    splats.setAttribute('position',new T.Float32BufferAttribute(dots,3));
    splats.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    splats.setAttribute('brush',new T.Float32BufferAttribute(sizes,3));
    return {stone, splats};
  }

  // Ragged clusters of leaves on slender branching stems break up the two near banks.
  function thickets(stone) {
    const xyz=[], params=[], normals=[];
    const p=stone.attributes.position.array, n=stone.attributes.normal.array;
    for(let i=0; i<p.length; i+=3) {
      if(p[i+2]<-48 || p[i+1]<.14 || p[i+1]>6 || n[i+1]<.39 || random()>.059) continue;
      const height=.6+random()**2*1.72;
      for(let branch=0;branch<6;branch++) {
        const x=signed()*.57, z=signed()*.45, length=height*(1.16-.74*Math.abs(x))*(.8+random()*.2);
        for(let j=0;j<20;j++) {
          const v=j/20, crown=.19*Math.sin(Math.PI*max(0,(v-.31)/.69));
          xyz.push(p[i]+x*v*length+crown*signed(),p[i+1]+v*length,p[i+2]+length*z*v+crown*signed());
          normals.push(x,.27*v,.65);
          params.push(crown*(1.44+random())+.095,random(),2);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('brush',new T.Float32BufferAttribute(params,3));
    return g;
  }

  function threads() {
    const g=new T.BufferGeometry(), knots=[];
    for(let i=0;i<32000;i++) {
      const strand=i%68;
      knots.push(random(),strand/68,random());
    }
    g.setAttribute('position',new T.Float32BufferAttribute(knots,3));
    return g;
  }

  function motes() {
    const cloud = new T.BufferGeometry(), xyz = [], params = [];
    for (let i=0; i<6800; i++) {
      const a = random(), z = 23-a*89, x = signed()*(16+a*36);
      xyz.push(x,pow(random(),2.7)*(6+14*a)+.02,z);
      params.push(.013+.062*random()**3,random(),random());
    }
    cloud.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    cloud.setAttribute('brush',new T.Float32BufferAttribute(params,3));
    return cloud;
  }

  // A sparse foreground screen gives the river banks a readable near plane.
  // It stays as line segments so it adds depth without another large point cloud.
  function reedbed() {
    const xyz = [], params = [];
    for (let i = 0; i < 172; i++) {
      const side = i & 1 ? 1 : -1;
      const z = 19 - random() * 86;
      const bank = 12.2 + random() * 8.8 + (z < -34 ? random() * 3.7 : 0);
      const x = side * bank;
      const height = .42 + random() * (z > -30 ? 1.08 : .72);
      const lean = -side * (.14 + random() * .46) + signed() * .11;
      const phase = random() * tau;
      let px = x, py = .04, pz = z;
      for (let j = 1; j <= 4; j++) {
        const v = j / 4;
        const bend = v * v;
        const nx = x + lean * bend + signed() * .028;
        const ny = .04 + height * v;
        const nz = z + side * .08 * Math.sin(v * Math.PI) + signed() * .018;
        xyz.push(px, py, pz, nx, ny, nz);
        params.push(phase, height, side, phase, height, side);
        px = nx; py = ny; pz = nz;
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('reed', new T.Float32BufferAttribute(params, 3));
    return g;
  }

  function bambooGrove() {
    const xyz = [], params = [];
    for (let i = 0; i < 126; i++) {
      const side = i & 1 ? 1 : -1;
      const z = 17 - random() * 78;
      const x = side * (9.8 + random() * 5.7);
      const height = 1.4 + random() * 2.9;
      const lean = signed() * .24 + side * .16;
      const phase = random() * tau;
      let px = x, py = .05, pz = z;
      for (let j = 1; j <= 5; j++) {
        const v = j / 5;
        const bend = v * v;
        const nx = x + lean * bend;
        const ny = .05 + height * v;
        const nz = z + side * .18 * bend;
        xyz.push(px, py, pz, nx, ny, nz);
        params.push(phase, height, side, phase, height, side);
        px = nx; py = ny; pz = nz;
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('reed', new T.Float32BufferAttribute(params, 3));
    return g;
  }

  function terraces() {
    const xyz = [], params = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 24; i++) {
        const z = -5 - i * 3.25;
        const height = .18 + i * .14;
        const outer = 7.3 + i * .64;
        const inner = 1.45 + i * .11;
        const bend = signed() * .22;
        const edge = .42 + random() * .24;
        const a = [side * inner, height, z];
        const b = [side * outer, height + .02, z + bend];
        const c = [side * outer, height + .04, z - edge + bend];
        const d = [side * inner, height + .02, z - edge];
        xyz.push(...a, ...b, ...c, ...a, ...c, ...d);
        for (let corner = 0; corner < 6; corner++) params.push(i * .37, height, side);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('terrace', new T.Float32BufferAttribute(params, 3));
    return g;
  }

  function elephantArch() {
    const shape = new T.Shape();
    shape.moveTo(-5.9, 0);
    shape.lineTo(-5.75, 4.7);
    shape.quadraticCurveTo(-5.1, 9.8, -.05, 10.5);
    shape.quadraticCurveTo(4.9, 9.8, 5.55, 4.5);
    shape.lineTo(5.35, 0);
    shape.lineTo(2.75, 0);
    shape.lineTo(2.58, 4.2);
    shape.quadraticCurveTo(2.05, 6.45, 0, 6.8);
    shape.quadraticCurveTo(-2.05, 6.45, -2.5, 4.05);
    shape.lineTo(-2.7, 0);
    shape.closePath();
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: 2.8,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: .14,
      bevelThickness: .12,
      curveSegments: 14
    });
    geometry.translate(0, -.45, -34);
    return geometry;
  }

  function moonMountain() {
    const geometry = new T.TorusGeometry(4.35, 1.08, 14, 64);
    geometry.translate(0, 7.2, -51);
    return geometry;
  }

  const lantern = new T.Vector3(-2.87,.99,0);
  const pole = new T.Vector3(-2.35,0,1.22);
  function raft() {
    const vertices = [], paint = [], indices = [];
    const v = (x,y,z) => new T.Vector3(x,y,z);
    // Sweep changing cross sections for the culms, the clothes and the wicker basket.
    function sweep(path, tint, sides=10, rough=0) {
      const start = vertices.length/3;
      const axis = v(...path.at(-1)).sub(v(...path[0])).normalize();
      const u = (Math.abs(axis.z)>.99 ? v(0,1,0) : v(0,0,1)).cross(axis).normalize(), w = axis.clone().cross(u);
      for (let j=0; j<path.length; j++) {
        const [x,y,z,r,depth=r] = path[j];
        for (let i=0; i<sides; i++) {
          const angle = i/sides*tau, fold = 1 + rough*(sin(angle*7)+.32*signed());
          const point = v(x,y,z).addScaledVector(u,r*cos(angle)*fold).addScaledVector(w,depth*sin(angle)*fold);
          vertices.push(...point.toArray());
          paint.push(...tint);
          const k = start + j*sides + i, l = start + j*sides + (i+1)%sides;
          if (j) indices.push(k-sides,l-sides,k, k,l-sides,l);
        }
      }
    }
    function rod(a,b,r,color,r2=r) { sweep([[...a,r],[...b,r2]],color,8); }
    const cane = [.32,.21,.115], rope = [.18,.126,.086], ink = [.042,.063,.078];
    for (let j=-4; j<=4; j++) {
      const z = .15*j, r = .079+signed()*.006;
      const left = -3.32+signed()*.09, right = 3.32+signed()*.09;
      sweep([[left,.26,z,.001],[left,.26,z,r],[-2.8,.134,z,r],[-1.85,.077,z,r],
        [1.73,.077,z,r],[2.65,.105,z,r],[right,.19,z,r],[right,.19,z,.001]],cane);
      for (let i=-4; i<=4; i++) {
        const x = i*.58+signed()*.1;
        rod([x,.082,z],[x+.024,.082,z],r+.005,rope);
      }
    }
    for (const x of [-2.51,-1.65,-.44,.44,1.52,2.4]) rod([x,.185,-.69],[x,.185,.69],.033,rope);
    for (let i=0; i<10; i++) {
      const y = .2+i*.043, r = .32+.092*sin(i*.36);
      rod([1.54,y,.09],[1.54,y+.047,.09],r,i%2 ? rope : cane);
    }
    sweep([[1.54,.6,.09,.3],[1.54,.64,.09,.35],[1.54,.67,.09,.0]],ink);
    for(let j=0;j<16;j++) {
      const a=j*tau/16;
      sweep([.2,.39,.61].map((y,k)=>[1.54+cos(a)*[.32,.428,.32][k],y,.09+sin(a)*[.32,.428,.32][k],.012]),cane,5);
    }
    const arc=[];
    for(let j=0;j<=18;j++) arc.push([1.54+.34*cos(j*Math.PI/18),.58+.32*sin(j*Math.PI/18),.09,.016]);
    sweep(arc,rope);
    // Broad hat, indigo coat, outstretched sleeves and punting pole.
    rod([-.5,.185,.12],[-.71,.19,.145],.063,ink);
    rod([.215,.185,-.07],[.027,.19,-.05],.068,ink);
    sweep([[-.52,.19,.12,.068],[-.5,.46,.108,.089],[-.53,.61,.09,.091],[-.27,1.07,0,.12]],ink);
    rod([.165,.18,-.07],[-.1,1.04,0],.077,ink,.136);
    sweep([[-.135,.69,0,.37,.242],[-.18,.99,0,.29,.185],[-.245,1.28,0,.175,.157],
      [-.356,1.54,0,.221,.19],[-.419,1.67,0,.118]], [.075,.128,.148],32,.133);
    rod([-.251,1.2,0],[-.26,1.275,0],.219,[.34,.073,.035]);
    sweep([[-.35,1.53,.105,.122],[-.26,1.36,.214,.12],[-.057,1.286,.314,.11],[.167,1.5,.31,.078]],ink);
    sweep([[-.42,1.55,-.076,.12],[-.676,1.4,.088,.11],[-.787,1.248,.321,.104],[-.647,1.055,.588,.074]],ink);
    sweep([[-.42,1.615,0,.072],[-.497,1.71,0,.115],[-.48,1.869,0,.133],[-.47,1.93,0,.02]],rope);
    sweep([[-.485,1.801,0,.035],[-.485,1.825,0,.383],[-.485,1.848,0,.381],[-.448,2.036,0,.02]],cane,40,.016);
    rod([-.767,1.827,.024],[-.574,1.574,.131],.008,rope);
    rod([-.147,1.842,.033],[-.429,1.594,.138],.008,rope);
    rod(pole.toArray(),[1.1,2.088,-.03],.023,cane,.015);
    for(const x of [-.652,.19]) {
      const y=(x+2.35)*.605, z=1.22-(x+2.35)*.362;
      rod([x-.054,y-.032,z+.02],[x+.053,y+.031,z-.019],.05,cane);
    }
    sweep([[-2.35,.17,0,.027],[-2.45,1.06,0,.022],[-2.59,1.33,0,.016],
      [-2.76,1.35,0,.014],[-2.87,1.27,0,.012],[-2.87,1.1,0,.01]],rope);
    sweep([[-2.87,.81,0,.084],[-2.87,.87,0,.115],[-2.87,1.1,0,.109],[-2.87,1.16,0,.06]], [3,1.9,.68]);
    for (const y of [.82,1.11]) rod([-2.87,y,0],[-2.87,y+.041,0],.126,ink);
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('dye',new T.Float32BufferAttribute(paint,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  return {
    landscape, grain, motes, reedbed, bambooGrove, terraces, elephantArch, moonMountain,
    raft, lantern, pole, thickets, threads
  };
})();
