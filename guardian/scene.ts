import { BufferGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, OctahedronGeometry, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { createEgo } from './egoModel';

const down = new Vector3(0,-1,0);
function fit(part: Mesh, start: Vector3, end: Vector3) {
  const direction = end.clone().sub(start);
  part.position.copy(start);
  part.scale.y = direction.length()/300;
  part.quaternion.setFromUnitVectors(down,direction.normalize());
}
function smoother(t:number) {
  const x = Math.max(0,Math.min(1,t));
  return x*x*x*(x*(x*6-15)+10);
}

// Timing (ms) for slow, weighty, cinematic full-body two-handed scythe strike.
const COIL_END = 880;
const CUT_START = 880;
const CUT_DUR = 980;
const HIT_AT = CUT_START + CUT_DUR * 0.5; // Exact midpoint when blade tip passes (cardX, cardY)
const RECOVER_START = 2080;
const RECOVER_DUR = 1280;
const TOTAL_DUR = RECOVER_START + RECOVER_DUR;

// Waist origin in world space (matches egoModel.ts).
const WAIST_X = 790;
const WAIST_Y = -1060;
const WAIST_Z = 12;

// Exact blade tip offset in weapon local space (from egoModel.ts: [866,57,318] - [1225,651,316]).
const TIP_LOCAL_X = -359;
const TIP_LOCAL_Y = 594;

// Inverse-solve weapon pivot inside `waist` local space so the blade tip sits precisely at (wx, wy).
function pivotForTip(
  wx: number, wy: number,
  waistX: number, waistY: number, waistLean: number,
  weaponAngle: number
) {
  const dx = wx - waistX;
  const dy = wy - waistY;
  const cw = Math.cos(-waistLean), sw = Math.sin(-waistLean);
  const localTipX = dx * cw - dy * sw;
  const localTipY = dx * sw + dy * cw;
  const ca = Math.cos(weaponAngle), sa = Math.sin(weaponAngle);
  return {
    x: localTipX - (TIP_LOCAL_X * ca - TIP_LOCAL_Y * sa),
    y: localTipY - (TIP_LOCAL_X * sa + TIP_LOCAL_Y * ca),
  };
}

export function mount(stage: HTMLElement) {
  const renderer = new WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  const scene = new Scene();
  const camera = new OrthographicCamera(170,2270,45,-1075,1,5000);
  camera.position.z=2500;
  const ego=createEgo();
  scene.add(ego.body);
  const wide=stage.closest('sdes-ego')!.hasAttribute('wide');
  const nodes: Vector3[]=[], links:Vector3[]=[];
  const diamond=new OctahedronGeometry(6);
  const signal=new MeshBasicMaterial({color:0x89ffca,transparent:true,opacity:.62});
  const thread=new LineBasicMaterial({color:0x34b780,transparent:true,opacity:.22});
  if(wide) for(let i=0;i<120;i++){
    const p=new Vector3((i%15-2)*235+Math.sin(i*23)*94,210-Math.floor(i/15)*217+Math.cos(i*27)*96,-470);
    const dot=new Mesh(diamond,signal);
    dot.position.copy(p);
    dot.scale.setScalar(i%4===0?1.6:.85);
    scene.add(dot);
    if(i%15) links.push(nodes[i-1],p);
    if(i>=15) links.push(nodes[i-15],p);
    if(i>=16 && i%3===1) links.push(nodes[i-16],p);
    nodes.push(p);
  }
  const net=new BufferGeometry().setFromPoints(links);
  if(wide) scene.add(new LineSegments(net,thread));

  let upward=false, width=2100, height=1120;
  stage.prepend(renderer.domElement);
  let raf=0, start=0, hit=false, elapsed=0, variation=0, activeMotion=false;

  // Shoulders inside `waist` local space so arms stay anatomically anchored through every lean & lunge.
  const shoulders=[
    new Vector3(1035-WAIST_X,-534-WAIST_Y,4-WAIST_Z),
    new Vector3(640-WAIST_X,-536-WAIST_Y,120-WAIST_Z),
  ];

  const idleWeapon = new Vector3(1225-WAIST_X,-651-WAIST_Y,316-WAIST_Z);
  const idleAngle = -0.04;

  function pose(ms:number, breathTime:number) {
    const breath=Math.sin(breathTime*1.9);
    const sway=Math.sin(breathTime*0.95);

    const coil=activeMotion ? smoother(ms/COIL_END) : 0;
    const cut=activeMotion ? smoother((ms-CUT_START)/CUT_DUR) : 0;
    const recover=activeMotion ? smoother((ms-RECOVER_START)/RECOVER_DUR) : 0;
    const wind=coil*(1-cut);
    const reach=cut*(1-recover);
    const strikeArc=Math.sin(cut*Math.PI);
    const glow=activeMotion ? Math.max(0,1-Math.abs(ms-HIT_AT)/420) : 0;

    ego.material.uniforms.clock.value=breathTime;
    ego.material.uniforms.strike.value=glow;

    // ── FULL-BODY WEIGHT, LEAN & LUNGE (waist pivot) ──
    // In unmirrored Three.js space, EGO stands on the LEFT facing +X (RIGHT) directly at the card!
    // Mirroring with .from-right puts EGO on the RIGHT facing LEFT directly at the card!
    const waistX = WAIST_X - 75*wind + 175*reach + 7*sway;
    const waistY = WAIST_Y - 22*wind - 30*reach*(upward ? -0.4 : 1) + 10*breath;
    const waistLean = 0.11*wind - 0.14*reach + 0.01*breath;
    const torsoYaw = -0.07*wind + 0.11*reach;

    ego.waist.position.set(waistX, waistY, WAIST_Z);
    ego.waist.rotation.z = waistLean;
    ego.waist.rotation.y = torsoYaw;

    // Head + mask locked as one unit; eyes always stay fixed directly on the target card.
    ego.head.rotation.z = -waistLean*0.72 + (upward ? 0.05 : -0.04)*reach;
    ego.head.rotation.y = 0.06*wind - 0.03*reach + 0.015*sway;
    ego.head.rotation.x = (upward ? -0.04 : 0.05)*reach + 0.015*breath;

    if(wide) {
      // Exact card center in unmirrored world space (70% width, 52% down from top).
      const cardX = camera.left + width * 0.70;
      const cardY = camera.top - height * 0.52;

      // Tip-guided two-handed scythe arc:
      // At cut=0.5 (HIT_AT), the blade tip passes EXACTLY through (cardX, cardY)!
      const tipStartX = cardX - 290;
      const tipEndX   = cardX + 290;
      const tipStartY = upward ? cardY - 270 : cardY + 260;
      const tipEndY   = upward ? cardY + 270 : cardY - 260;

      // Downward slash tilts clockwise (-Z) cleanly across the card; rising slash sweeps counter-clockwise.
      const angleStart = upward ? -1.95 : -1.05;
      const angleEnd   = upward ? -1.15 : -2.12;

      const tipX = tipStartX + (tipEndX - tipStartX) * cut;
      const tipY = tipStartY + (tipEndY - tipStartY) * cut + variation * strikeArc;
      const strikeAngle = angleStart + (angleEnd - angleStart) * cut;

      // Solve exact weapon pivot during the strike so the blade tip nails (cardX, cardY).
      const solved = pivotForTip(tipX, tipY, waistX, waistY, waistLean, strikeAngle);

      // Windup holds the blade coiled near EGO's shoulder/hip ready to sweep cleanly across (cardX, cardY).
      const windTipX = cardX - 520;
      const windTipY = upward ? cardY - 290 : cardY + 340;
      const windAngle = upward ? -1.18 : -0.75;
      const windPivot = pivotForTip(windTipX, windTipY, waistX, waistY, waistLean, windAngle);

      // Blend cleanly: idle -> windup -> exact tip-guided strike (hits dx=0, dy=0 at HIT_AT) -> idle.
      const strikeBlend = smoother(cut * 2.4);
      const engaged = coil * (1 - recover);
      const targetX = windPivot.x + (solved.x - windPivot.x) * strikeBlend;
      const targetY = windPivot.y + (solved.y - windPivot.y) * strikeBlend;
      const targetAng = windAngle + (strikeAngle - windAngle) * strikeBlend;
      const px = idleWeapon.x + (targetX - idleWeapon.x) * engaged;
      const py = idleWeapon.y + (targetY - idleWeapon.y) * engaged + 7 * breath * (1 - reach);
      const pz = idleWeapon.z + (65 * wind + 115 * reach + 28 * strikeArc);
      const ang = idleAngle + (targetAng - idleAngle) * engaged;

      ego.weapon.position.set(px, py, pz);
      ego.weapon.rotation.z = ang;
      ego.weapon.rotation.y = 0.06*strikeArc - 0.05*wind;

      signal.opacity = 0.52 + 0.24*Math.sin(breathTime*2.4) + 0.22*glow;
      thread.opacity = 0.20 + 0.12*glow;
    } else {
      const cardX = 1520, cardY = -520;
      const tipX = (cardX - 240) + 480 * cut;
      const tipY = (cardY + 210) - 420 * cut;
      const strikeAngle = -1.05 - 1.0 * cut;
      const solved = pivotForTip(tipX, tipY, waistX, waistY, waistLean, strikeAngle);
      const windPivot = pivotForTip(cardX - 420, cardY + 280, waistX, waistY, waistLean, -0.75);

      ego.weapon.position.set(
        idleWeapon.x + (windPivot.x - idleWeapon.x)*wind + (solved.x - idleWeapon.x)*reach,
        idleWeapon.y + (windPivot.y - idleWeapon.y)*wind + (solved.y - idleWeapon.y)*reach + 6*breath*(1-reach),
        idleWeapon.z + 60*(wind+reach)
      );
      ego.weapon.rotation.z = idleAngle + (-0.75 - idleAngle)*wind + (strikeAngle - idleAngle)*reach;
      ego.weapon.rotation.y = 0.04*strikeArc;
    }

    ego.weapon.updateMatrix();
    ego.arms.forEach(({hand,upper,lower},i)=>{
      const grip=hand.position.clone().applyMatrix4(ego.weapon.matrix);
      const shoulder=shoulders[i];
      const elbow=shoulder.clone().lerp(grip,0.52);
      elbow.x += i ? -88 : 48;
      elbow.y -= i ? 148 : 178;
      elbow.z += i ? 130 : 28;
      fit(upper,shoulder,elbow);
      fit(lower,elbow,grip);
    });
    renderer.render(scene,camera);
  }

  const resize=()=>{
    if(!stage.clientWidth) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
    renderer.setSize(stage.clientWidth,stage.clientHeight,false);
    if(wide){
      const aspect=stage.clientWidth/stage.clientHeight;
      width=Math.max(1910,1100*aspect);
      height=width/aspect;
      // Place EGO's torso (x=800) around 30% from LEFT facing RIGHT directly at the card at 70%!
      // When .from-right mirrors the canvas (scaleX(-1)), EGO stands at 70% facing LEFT at the card at 30%!
      camera.left=800-width*0.30;
      camera.right=camera.left+width;
      camera.top=32+(height-1100)*0.34;
      camera.bottom=camera.top-height;
      camera.updateProjectionMatrix();
    } else {
      camera.left=-120;
      camera.right=1960;
      camera.top=45;
      camera.bottom=-1075;
      camera.updateProjectionMatrix();
    }
    pose(elapsed, performance.now()/1000);
  };

  const observer=new ResizeObserver(resize);
  observer.observe(stage);
  resize();

  function frame(now:number) {
    if(!start) start=now;
    elapsed=now-start;
    if(activeMotion && elapsed>=HIT_AT && !hit) {
      hit=true;
      stage.classList.add('guardian-hit');
    }
    pose(activeMotion ? Math.min(elapsed, TOTAL_DUR) : 0, now/1000);
    if(activeMotion) raf=requestAnimationFrame(frame);
  }

  return {
    play(motion:boolean) {
      cancelAnimationFrame(raf);
      stage.classList.remove('guardian-hit');
      start=elapsed=0;
      hit=false;
      activeMotion=motion;
      variation=Math.random()*30-15;
      if(wide) {
        const onLeft=motion ? Math.random()<0.5 : false;
        upward=motion && Math.random()<0.5;
        stage.classList.toggle('from-left',onLeft);
        stage.classList.toggle('from-right',!onLeft);
        stage.classList.toggle('rising',upward);
        stage.classList.toggle('guardian-still',!motion);
      }
      if(motion) raf=requestAnimationFrame(frame);
      else pose(0, performance.now()/1000);
    },
    dispose(){
      cancelAnimationFrame(raf);
      observer.disconnect();
      scene.traverse(o=>{ if(o instanceof Mesh) o.geometry.dispose(); });
      ego.material.dispose();
      net.dispose(); signal.dispose(); thread.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
