import * as THREE from 'three';
import { AircraftId, LiveryConfig } from '../types/flight';

/**
 * Draws a crisp, distinctive vector AIRLINE EMBLEM LOGO (ZERO text/words!) onto a tail fin canvas.
 * Every one of the 22 airlines gets a unique, recognizable geometric tail emblem inspired by real-world
 * aviation liveries (speedbirds, globes, crowns, cranes, widgets, aurora ribbons, sunbursts, etc.).
 */
export function drawAirlineTailLogo(
  ctx: CanvasRenderingContext2D,
  livery: LiveryConfig,
  cx: number,
  cy: number,
  size: number
): void {
  const accent = livery.tailAccent || '#f59e0b';
  const stripe = livery.accentStripe || '#ef4444';
  const ink = livery.tailTextColor || '#ffffff';

  ctx.save();
  ctx.translate(cx, cy);

  switch (livery.id) {
    case 'southeast-air': {
      // Swept Tri-Color Heart Emblem (iconic canyon blue / red / gold)
      ctx.beginPath();
      ctx.moveTo(0, size * 0.48);
      ctx.bezierCurveTo(-size * 0.58, size * 0.12, -size * 0.56, -size * 0.42, -size * 0.2, -size * 0.42);
      ctx.bezierCurveTo(-size * 0.04, -size * 0.42, 0, -size * 0.24, 0, -size * 0.16);
      ctx.bezierCurveTo(0, -size * 0.24, size * 0.04, -size * 0.42, size * 0.2, -size * 0.42);
      ctx.bezierCurveTo(size * 0.56, -size * 0.42, size * 0.58, size * 0.12, 0, size * 0.48);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(-size * 0.7, size * 0.15);
      ctx.lineTo(size * 0.7, -size * 0.45);
      ctx.lineTo(size * 0.7, -size * 0.05);
      ctx.lineTo(-size * 0.7, size * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-size * 0.7, size * 0.42);
      ctx.lineTo(size * 0.7, -size * 0.16);
      ctx.lineTo(size * 0.7, size * 0.12);
      ctx.lineTo(-size * 0.7, size * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = size * 0.045;
      ctx.stroke();
      break;
    }

    case 'deltaah': {
      // Iconic Bold Split Crimson Delta Widget
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.52);
      ctx.lineTo(-size * 0.5, size * 0.36);
      ctx.lineTo(0, size * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.52);
      ctx.lineTo(size * 0.5, size * 0.36);
      ctx.lineTo(0, size * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-size * 0.5, size * 0.42);
      ctx.lineTo(0, size * 0.26);
      ctx.lineTo(size * 0.5, size * 0.42);
      ctx.lineTo(0, size * 0.36);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'unitted': {
      // Wireframe Global Meridian Sphere Emblem
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = size * 0.045;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = size * 0.032;
      for (const rx of [0.16, 0.32]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, size * rx, size * 0.44, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const yOff of [-0.22, 0, 0.22]) {
        ctx.beginPath();
        ctx.ellipse(0, size * yOff, size * 0.41, size * 0.1, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'amerikanair': {
      // Stylized Eagle Flight Mark + Red/White/Blue Feather Ribbon
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(-size * 0.45, size * 0.12);
      ctx.quadraticCurveTo(0, -size * 0.45, size * 0.48, -size * 0.22);
      ctx.lineTo(size * 0.12, -size * 0.04);
      ctx.lineTo(size * 0.36, size * 0.06);
      ctx.lineTo(-size * 0.28, size * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-size * 0.46, size * 0.36);
      ctx.lineTo(size * 0.46, -size * 0.04);
      ctx.lineTo(size * 0.46, size * 0.14);
      ctx.lineTo(-size * 0.46, size * 0.52);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'britisshair': {
      // Swept Union Speedbird Ribbon
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-size * 0.56, size * 0.22);
      ctx.bezierCurveTo(-size * 0.15, -size * 0.38, size * 0.25, -size * 0.32, size * 0.56, -size * 0.12);
      ctx.bezierCurveTo(size * 0.18, -size * 0.04, -size * 0.12, 0.12 * size, -size * 0.56, size * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-size * 0.52, size * 0.06);
      ctx.bezierCurveTo(-size * 0.1, -size * 0.48, size * 0.32, -size * 0.44, size * 0.54, -size * 0.26);
      ctx.bezierCurveTo(size * 0.22, -size * 0.24, -size * 0.1, -size * 0.18, -size * 0.52, size * 0.16);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'lufthanxa': {
      // Iconic Golden Crane in Circle
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = size * 0.055;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-size * 0.38, size * 0.08);
      ctx.lineTo(size * 0.36, -size * 0.22);
      ctx.lineTo(size * 0.06, -size * 0.02);
      ctx.lineTo(size * 0.32, size * 0.14);
      ctx.lineTo(-size * 0.04, size * 0.08);
      ctx.lineTo(-size * 0.3, size * 0.24);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'airfrancc': {
      // Angled Tricolor Ribbon Stripes + Winged Seahorse Accent
      const bars = [
        { x: -size * 0.34, color: '#1e3a8a', w: size * 0.16 },
        { x: -size * 0.1, color: '#1d4ed8', w: size * 0.16 },
        { x: size * 0.16, color: '#e11d48', w: size * 0.2 },
      ];
      for (const b of bars) {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(b.x, size * 0.44);
        ctx.lineTo(b.x + size * 0.22, -size * 0.44);
        ctx.lineTo(b.x + size * 0.22 + b.w, -size * 0.44);
        ctx.lineTo(b.x + b.w, size * 0.44);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'emiratz': {
      // Desert Sunburst Crescent & Flowing Flag Ribbons
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -size * 0.04, size * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = livery.tailPrimary;
      ctx.beginPath();
      ctx.arc(size * 0.12, -size * 0.1, size * 0.26, 0, Math.PI * 2);
      ctx.fill();
      // 3 sweeping ribbons
      const ribbonColors = ['#16a34a', '#ffffff', '#0f172a'];
      ribbonColors.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        const y0 = size * (0.18 + i * 0.11);
        ctx.moveTo(-size * 0.48, y0 + size * 0.08);
        ctx.quadraticCurveTo(0, y0 - size * 0.08, size * 0.48, y0 - size * 0.02);
        ctx.lineTo(size * 0.48, y0 + size * 0.06);
        ctx.quadraticCurveTo(0, y0, -size * 0.48, y0 + size * 0.15);
        ctx.closePath();
        ctx.fill();
      });
      break;
    }

    case 'qatarrair': {
      // Stylized Horned Oryx Emblem in Pearl White
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-size * 0.32, size * 0.42);
      ctx.quadraticCurveTo(-size * 0.12, size * 0.05, -size * 0.02, -size * 0.14);
      ctx.lineTo(size * 0.36, -size * 0.02);
      ctx.lineTo(size * 0.12, size * 0.12);
      ctx.lineTo(size * 0.02, size * 0.42);
      ctx.closePath();
      ctx.fill();
      // Swept Twin Oryx Horns
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = size * 0.055;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-size * 0.02, -size * 0.12);
      ctx.quadraticCurveTo(-size * 0.18, -size * 0.46, -size * 0.42, -size * 0.42);
      ctx.moveTo(size * 0.06, -size * 0.1);
      ctx.quadraticCurveTo(-size * 0.05, -size * 0.44, -size * 0.28, -size * 0.48);
      ctx.stroke();
      break;
    }

    case 'singaporrair': {
      // Golden SilverKris Stylized Soaring Bird
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(-size * 0.46, size * 0.36);
      ctx.lineTo(size * 0.04, -size * 0.48);
      ctx.lineTo(size * 0.14, -size * 0.12);
      ctx.lineTo(size * 0.48, -size * 0.26);
      ctx.lineTo(size * 0.16, size * 0.12);
      ctx.lineTo(size * 0.4, size * 0.36);
      ctx.lineTo(-size * 0.06, size * 0.18);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'klmm': {
      // Royal Dutch Crown Emblem
      ctx.fillStyle = '#ffffff';
      // Crown base
      ctx.fillRect(-size * 0.36, size * 0.16, size * 0.72, size * 0.14);
      // 3 crown arches
      ctx.beginPath();
      ctx.moveTo(-size * 0.36, size * 0.12);
      ctx.lineTo(-size * 0.42, -size * 0.18);
      ctx.lineTo(-size * 0.16, 0);
      ctx.lineTo(0, -size * 0.3);
      ctx.lineTo(size * 0.16, 0);
      ctx.lineTo(size * 0.42, -size * 0.18);
      ctx.lineTo(size * 0.36, size * 0.12);
      ctx.closePath();
      ctx.fill();
      // Crown jewel dots & cross
      for (const [dx, dy] of [[-0.42, -0.24], [0, -0.38], [0.42, -0.24]]) {
        ctx.beginPath();
        ctx.arc(size * dx, size * dy, size * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'turkisshair': {
      // Iconic White Wild Goose in Crimson Circle
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = size * 0.05;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-size * 0.36, size * 0.2);
      ctx.quadraticCurveTo(-size * 0.05, -size * 0.38, size * 0.36, -size * 0.24);
      ctx.quadraticCurveTo(size * 0.04, -size * 0.04, size * 0.28, size * 0.22);
      ctx.quadraticCurveTo(-size * 0.04, size * 0.04, -size * 0.36, size * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'qantass': {
      // Leaping Silver-White Outback Dart Silhouette
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-size * 0.48, size * 0.38);
      ctx.quadraticCurveTo(-size * 0.16, size * 0.22, size * 0.1, -size * 0.12);
      ctx.lineTo(size * 0.44, -size * 0.34);
      ctx.lineTo(size * 0.34, -size * 0.02);
      ctx.lineTo(size * 0.08, size * 0.14);
      ctx.lineTo(size * 0.24, size * 0.38);
      ctx.lineTo(-size * 0.06, size * 0.22);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'alaskaa': {
      // Flowing Northern Lights Aurora Wave + North Star
      const waveCols = ['#34d399', '#38bdf8', '#a7f3d0'];
      waveCols.forEach((col, i) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = size * 0.075;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const oy = (i - 1) * size * 0.16;
        ctx.moveTo(-size * 0.46, oy + size * 0.22);
        ctx.bezierCurveTo(-size * 0.15, oy - size * 0.28, size * 0.18, oy + size * 0.32, size * 0.46, oy - size * 0.18);
        ctx.stroke();
      });
      // 4-point Polaris star
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? size * 0.2 : size * 0.065;
        const px = -size * 0.18 + Math.cos(ang) * r;
        const py = -size * 0.24 + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'indiaair': {
      // Golden Chakram / Royal Lotus Medallion
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = size * 0.05;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      for (let i = 0; i < 12; i++) {
        const ang = (i * Math.PI * 2) / 12;
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.1);
        ctx.lineTo(size * 0.06, -size * 0.38);
        ctx.lineTo(-size * 0.06, -size * 0.38);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.13, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'aurorahawaiyaan': {
      // Blooming Tropical Hibiscus / Orchid Petals
      const petalColors = ['#f472b6', '#e879f9', '#fb7185', '#f472b6', '#c084fc'];
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 5 - Math.PI / 2);
        ctx.fillStyle = petalColors[i];
        ctx.beginPath();
        ctx.ellipse(0, -size * 0.24, size * 0.16, size * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.11, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sperit': {
      // Bold Geometric Black & Gold Triple Aero Chevrons
      for (let i = -1; i <= 1; i++) {
        const yOff = i * size * 0.24;
        ctx.fillStyle = i === 0 ? '#ffffff' : '#09090b';
        ctx.beginPath();
        ctx.moveTo(-size * 0.44, yOff + size * 0.12);
        ctx.lineTo(0, yOff - size * 0.14);
        ctx.lineTo(size * 0.44, yOff + size * 0.12);
        ctx.lineTo(size * 0.44, yOff + size * 0.25);
        ctx.lineTo(0, yOff - size * 0.01);
        ctx.lineTo(-size * 0.44, yOff + size * 0.25);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'flydxb': {
      // Dynamic Desert Falcon Wing + Sun Disc
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(-size * 0.14, -size * 0.12, size * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-size * 0.46, size * 0.36);
      ctx.quadraticCurveTo(0, -size * 0.14, size * 0.48, -size * 0.28);
      ctx.lineTo(size * 0.2, size * 0.06);
      ctx.lineTo(size * 0.42, size * 0.16);
      ctx.lineTo(-size * 0.2, size * 0.36);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'jettbloo': {
      // Modern Geometric Mosaic Diamond Grid
      const cols = ['#38bdf8', '#0ea5e9', '#bae6fd', '#ffffff'];
      let idx = 0;
      for (let r = -1; r <= 1; r++) {
        for (let c = -1; c <= 1; c++) {
          ctx.fillStyle = cols[idx++ % cols.length];
          ctx.save();
          ctx.translate(c * size * 0.28, r * size * 0.28);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-size * 0.11, -size * 0.11, size * 0.22, size * 0.22);
          ctx.restore();
        }
      }
      break;
    }

    case 'ryannair': {
      // Golden Winged Harp Crest
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = size * 0.065;
      ctx.beginPath();
      ctx.moveTo(-size * 0.26, size * 0.42);
      ctx.lineTo(-size * 0.26, -size * 0.42);
      ctx.bezierCurveTo(size * 0.42, -size * 0.42, size * 0.48, size * 0.12, -size * 0.26, size * 0.42);
      ctx.stroke();
      ctx.lineWidth = size * 0.025;
      for (let i = 1; i <= 4; i++) {
        const x = -size * 0.26 + i * size * 0.12;
        ctx.beginPath();
        ctx.moveTo(x, -size * 0.3 + i * size * 0.05);
        ctx.lineTo(x, size * 0.34 - i * size * 0.05);
        ctx.stroke();
      }
      break;
    }

    case '67air': {
      // Cyber Stealth Twin Lightning Bolt Hex Emblem
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = size * 0.05;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 - Math.PI / 6;
        const px = Math.cos(ang) * size * 0.46;
        const py = Math.sin(ang) * size * 0.46;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.moveTo(size * 0.1, -size * 0.34);
      ctx.lineTo(-size * 0.22, size * 0.04);
      ctx.lineTo(size * 0.02, size * 0.04);
      ctx.lineTo(-size * 0.1, size * 0.36);
      ctx.lineTo(size * 0.24, -size * 0.04);
      ctx.lineTo(0, -size * 0.04);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'wfs-house':
    default: {
      // yMaxAir Flagship Swept Twin-Wing Compass Emblem (no text!)
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.48);
      ctx.lineTo(size * 0.46, size * 0.28);
      ctx.lineTo(size * 0.16, size * 0.14);
      ctx.lineTo(0, -size * 0.12);
      ctx.lineTo(-size * 0.16, size * 0.14);
      ctx.lineTo(-size * 0.46, size * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.06);
      ctx.lineTo(size * 0.28, size * 0.42);
      ctx.lineTo(0, size * 0.28);
      ctx.lineTo(-size * 0.28, size * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = stripe;
      ctx.beginPath();
      ctx.arc(0, -size * 0.24, size * 0.07, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

/**
 * Generates a high-resolution vertical tail texture with sweeping livery accents
 * and a bold Airline Emblem Logo (NO airline text names!).
 */
export function createAirlineLogoTailTexture(livery: LiveryConfig): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 512, 512, 0);
  bgGrad.addColorStop(0, livery.tailPrimary);
  bgGrad.addColorStop(1, livery.tailSecondary || livery.tailPrimary);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Dynamic sweeping tail ribbons
  ctx.fillStyle = livery.tailAccent;
  ctx.beginPath();
  ctx.moveTo(0, 420);
  ctx.lineTo(512, 160);
  ctx.lineTo(512, 230);
  ctx.lineTo(0, 488);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = livery.accentStripe;
  ctx.beginPath();
  ctx.moveTo(0, 372);
  ctx.lineTo(512, 112);
  ctx.lineTo(512, 168);
  ctx.lineTo(0, 428);
  ctx.closePath();
  ctx.fill();

  // Crisp Airline Emblem Logo centered on fin (zero text!)
  drawAirlineTailLogo(ctx, livery, 286, 226, 220);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates a realistic painted fuselage side texture for parked & ambient airport aircraft
 * featuring real individual passenger windows, cabin exit doors, airline title on forward
 * fuselage, cheatline stripes, belly color, and registration code.
 */
export function createParkedAirlinerFuselageTexture(
  livery: LiveryConfig,
  aircraftId: AircraftId
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // CylinderGeometry side wrap: U wraps around circumference (0..1), V runs along length.
  // Draw clean top-to-bottom horizontal livery wrap with crisp windows on BOTH sides (U=0.25 & U=0.75)
  ctx.fillStyle = livery.fuselageTop || '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  // Bottom belly band along cylinder wrap edges (U near 0 and 0.5)
  const drawSideBand = (uCenter: number, mirrored: boolean) => {
    const bandW = W * 0.42;
    const x0 = uCenter * W - bandW * 0.5;

    ctx.save();
    // Cheatline stripe running longitudinally (along Y = fuselage length)
    ctx.fillStyle = livery.accentStripe || '#0ea5e9';
    ctx.fillRect(x0 + (mirrored ? bandW * 0.54 : bandW * 0.39), 28, bandW * 0.05, H - 56);

    ctx.fillStyle = livery.tailAccent || '#f59e0b';
    ctx.fillRect(x0 + (mirrored ? bandW * 0.6 : bandW * 0.34), 28, bandW * 0.028, H - 56);

    // Individual oval passenger windows!
    const isDoubleDeck = aircraftId === 'a380';
    const isSmall = aircraftId === 'c172' || aircraftId === 'kingair350' || aircraftId === 'learjet45';
    const winCount = isDoubleDeck ? 34 : isSmall ? 6 : aircraftId === 'es30' ? 11 : aircraftId === 'atr72' ? 18 : 26;
    const yStart = 88;
    const yEnd = H - 82;
    const winXMain = x0 + (mirrored ? bandW * 0.44 : bandW * 0.52);

    ctx.fillStyle = '#0f172a';
    for (let i = 0; i < winCount; i++) {
      const wy = yStart + (i / Math.max(1, winCount - 1)) * (yEnd - yStart);
      if (i === 4 || i === Math.floor(winCount * 0.52) || i === winCount - 2) continue; // Door gaps
      ctx.beginPath();
      ctx.roundRect(winXMain - 7, wy - 4, 14, 8, 3);
      ctx.fill();
      // Subtle specular glint inside each window
      ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.fillRect(winXMain - 4, wy - 2.5, 5, 3);
      ctx.fillStyle = '#0f172a';

      if (isDoubleDeck && i >= 2 && i <= winCount - 4) {
        const winXUpper = x0 + (mirrored ? bandW * 0.3 : bandW * 0.66);
        ctx.beginPath();
        ctx.roundRect(winXUpper - 6, wy - 3.5, 12, 7, 3);
        ctx.fill();
      }
    }

    // Cabin entry doors (outlined rectangles)
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 2;
    const doorPositions = isSmall ? [yStart + 40] : [yStart + 18, yEnd - 12];
    for (const dy of doorPositions) {
      ctx.strokeRect(winXMain - 14, dy - 10, 28, 18);
    }

    // Crisp Airline Name printed along the forward fuselage side (NOT on tail!)
    ctx.save();
    const titleX = x0 + (mirrored ? bandW * 0.25 : bandW * 0.72);
    ctx.translate(titleX, H * 0.34);
    ctx.rotate(mirrored ? -Math.PI / 2 : Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = livery.titleColor || '#0f172a';
    ctx.font = `900 ${isSmall ? 18 : 26}px "Inter", "Segoe UI", Arial, sans-serif`;
    ctx.fillText(livery.airline.toUpperCase(), 0, 0);
    ctx.restore();

    ctx.restore();
  };

  drawSideBand(0.25, false);
  drawSideBand(0.75, true);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
