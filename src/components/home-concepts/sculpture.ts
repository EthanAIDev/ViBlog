const TAU = Math.PI * 2;
const { cos, sin, sqrt } = Math;
type Vector = [number, number, number];
type Shape = { title:string; curve:(angle:number) => Vector; radius:number; scale:number };
const shapes: Shape[] = [
  {
    title:'环结', radius:.91, scale:.11,
    curve:t => [sin(t) + 2*sin(2*t), cos(t) - 2*cos(2*t), -sin(3*t)*1.23],
  },
  {
    title:'涟漪', radius:1.14, scale:.117,
    curve:t => [2.35*cos(t), 2.35*sin(t), 1.2*sin(4*t)],
  },
  {
    title:'双环', radius:.92, scale:.11,
    curve:t => [2.85*cos(t), 1.72*sin(2*t), 1.28*sin(t)],
  },
];

// Sweep a ring of samples around the tangent of a 3D curve.
// Store positions, surface normals and stripe coordinates once per shape.
function sample({ curve, radius }:Shape, rings:number, points:number) {
  const buffer = new Float32Array(rings * points * 7);
  let k = 0;
  for (let i=0; i<rings; i++) {
    const t = i * TAU / rings;
    const [x,y,z] = curve(t);
    const [a,b,c] = curve(t+.001);
    const dx=a-x, dy=b-y, dz=c-z;
    const length=Math.hypot(dx,dy,dz), planar=Math.hypot(dx,dy);
    const ux=dy/planar, uy=-dx/planar;
    const vx=-uy*dz/length, vy=ux*dz/length, vz=-planar/length;
    for (let j=0; j<points; j++) {
      const theta=j*TAU/points + .55*sin(t*3);
      const nx=cos(theta)*ux+sin(theta)*vx;
      const ny=cos(theta)*uy+sin(theta)*vy;
      const nz=sin(theta)*vz;
      const r=radius*(1+.052*cos(6*theta+2*t));
      buffer[k++]=x+r*nx;
      buffer[k++]=y+r*ny;
      buffer[k++]=z+r*nz;
      buffer[k++]=nx;
      buffer[k++]=ny;
      buffer[k++]=nz;
      buffer[k++]=cos(2*t-1.7+j*.021) + .13*cos(j*TAU/points*3);
    }
  }
  return buffer;
}

function palette(dark:boolean) {
  const shades:string[]=[];
  for (const [r,g,b] of (dark ? [[237,243,249],[255,86,18]] : [[20,24,29],[233,65,6]])) {
    for (let step=0; step<32; step++) shades.push('rgba('+[r,g,b,(step+1)/32].join(',')+')');
  }
  return shades;
}

export function displaySculpture(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  const figure=canvas.closest('figure')!;
  const title=figure.querySelector('figcaption span')!;
  const control=(action:string) => figure.querySelector<HTMLButtonElement>('[data-action="'+action+'"]')!;
  const pause=control('pause');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const ink={light:palette(false),dark:palette(true)};
  let index=0, visible=false, paused=motion.matches;
  let yaw=-.25, pitch=-.24, roll=.21, time=0;
  let width=0, height=0, resolution=1;
  let model=sample(shapes[0],480,88);
  let drag: { x:number; y:number; pointer:number } | null=null;
  let last=0, frame=0;

  function draw() {
    if (!ctx || !width) return;
    const colors=document.documentElement.dataset.theme==='dark'?ink.dark:ink.light;
    const unit=Math.min(height,width*.87)*shapes[index].scale;
    const angle=yaw+.24*sin(time*.43);
    const ca=cos(angle), sa=sin(angle), cb=cos(pitch), sb=sin(pitch);
    const cc=cos(roll), sc=sin(roll);
    ctx.setTransform(resolution,0,0,resolution,0,0);
    ctx.clearRect(0,0,width,height);
    const scale=unit/(width<460?44:63);
    for (let i=0; i<model.length; i+=7) {
      const nx=ca*model[i+3]+sa*model[i+5];
      const nz1=ca*model[i+5]-sa*model[i+3];
      const nz=sb*model[i+4]+cb*nz1;
      const ny=cb*model[i+4]-sb*nz1;
      const x=ca*model[i]+sa*model[i+2];
      const z1=ca*model[i+2]-sa*model[i];
      const y=cb*model[i+1]-sb*z1;
      const z=sb*model[i+1]+cb*z1;
      const depth=.73+.115*z;
      const light=.42+Math.max(-.29, -.18*nx-.34*ny+.32*nz);
      const warm=model[i+6]>.76;
      const intensity=Math.min(1, depth*(.35+light)*(warm?1.34:1)*(nz<0?.27:1));
      if (intensity<.08) continue;
      const size=scale*(.64+1.54*sqrt(intensity));
      const view=unit*(1+z*.022);
      const px=width*.5+view*(cc*x-sc*y);
      const py=height*.46+view*(sc*x+cc*y);
      ctx.fillStyle=colors[(warm?32:0)+Math.floor(31*intensity)];
      ctx.fillRect(px-size/2,py-size/2,size,size);
    }
  }
  function animate(now:number) {
    frame=0;
    if (!visible || paused || drag) return;
    if (now-last>33) {
      const delta=Math.min((now-last)*.001,.08);
      last=now;
      time+=delta;
      roll+=.105*delta;
      draw();
    }
    frame=requestAnimationFrame(animate);
  }
  function resume() {
    if (!frame && visible && !drag && !paused) frame=requestAnimationFrame(animate);
  }
  function setPaused(value:boolean) {
    paused=value;
    pause.classList.toggle('stopped',paused);
    pause.title=paused?'继续旋转':'暂停旋转';
    pause.setAttribute('aria-label',pause.title);
    resume();
  }
  function change(step:number) {
    index=(index+step+shapes.length)%shapes.length;
    yaw=-.25; pitch=-.24; roll=.21; time=0;
    title.textContent='0'+(index+1)+' / 03　'+shapes[index].title;
    model=sample(shapes[index],width<460?350:480,width<460?64:88);
    draw();
  }
  control('back').onclick=()=>change(-1);
  control('next').onclick=()=>change(1);
  pause.onclick=()=>setPaused(!paused);
  motion.onchange=()=>setPaused(motion.matches);
  setPaused(paused);
  canvas.onpointerdown=e=>{
    if (e.button!==0 || drag) return;
    drag={x:e.clientX,y:e.clientY,pointer:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if (!drag || drag.pointer!==e.pointerId) return;
    yaw+=(e.clientX-drag.x)*.007;
    pitch-=(e.clientY-drag.y)*.007;
    drag.x=e.clientX; drag.y=e.clientY;
    draw();
  };
  canvas.onlostpointercapture=()=>{ drag=null; resume() };
  canvas.onkeydown=e=>{
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key)) return;
    e.preventDefault();
    if (e.key===' ') setPaused(!paused);
    if (e.key==='ArrowLeft') yaw-=.18;
    if (e.key==='ArrowRight') yaw+=.18;
    if (e.key==='ArrowUp') pitch-=.18;
    if (e.key==='ArrowDown') pitch+=.18;
    draw();
  };
  new ResizeObserver(()=>{
    const previousWidth=width;
    width=canvas.clientWidth; height=canvas.clientHeight;
    if ((previousWidth<460)!==(width<460) || !previousWidth) model=sample(shapes[index],width<460?350:480,width<460?64:88);
    resolution=Math.min(2,Math.max(1.5,devicePixelRatio));
    canvas.width=Math.round(width*resolution); canvas.height=Math.round(height*resolution);
    draw();
  }).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    resume();
  }).observe(canvas);
}
