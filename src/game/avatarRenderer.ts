import { resolveAvatarParts } from './avatar';
import type { AvatarConfig, PlayerRole } from './types';

export interface DrawAvatarOptions {
  isSelf?: boolean;
  isCounting?: boolean;
  headStartLeft?: number;
  alerted?: boolean;
  squash?: number;
  scale?: number;
}

/**
 * Renders a top-down customized Kerala villager/seeker character onto 2D canvas.
 * Assumes ctx is already translated to actor center (0, 0).
 */
export function drawTopDownAvatar(
  ctx: CanvasRenderingContext2D,
  angle: number,
  role: PlayerRole,
  avatar: AvatarConfig,
  opts: DrawAvatarOptions = {},
) {
  const scale = opts.scale ?? 1;
  const squash = opts.squash ?? 1;
  const parts = resolveAvatarParts(avatar);

  ctx.save();
  ctx.scale(scale, scale);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.arc(2, 4, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(angle);
  ctx.scale(squash, 2 - squash);

  // Back Gear behind shoulders (-X side in top-down facing +X)
  if (parts.backGear === 'SCHOOL_SATCHEL') {
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-13.5, -6.8, 6.2, 13.6, 2);
    ctx.fill();
    ctx.stroke();
  } else if (parts.backGear === 'MUNDH_SHAWL') {
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = avatar.accentColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-11.8, -8.5, 4.5, 17, 2);
    ctx.fill();
    ctx.stroke();
  } else if (parts.backGear === 'KITE_SPOOL') {
    ctx.save();
    ctx.translate(-11.5, 3);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(0, 6.5);
    ctx.lineTo(-4.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (parts.backGear === 'LANTERN_PACK') {
    ctx.fillStyle = '#5c3317';
    ctx.beginPath();
    ctx.roundRect(-13, -5.5, 5.5, 11, 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(-12.5, -2.5, 1.8, 0, Math.PI * 2);
    ctx.arc(-12.5, 2.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shoulders / Torso silhouette
  const shoulderRy = avatar.gender === 'MALE' ? 12.6 : avatar.gender === 'FEMALE' ? 11.2 : 11.8;
  const shoulderRx = avatar.gender === 'MALE' ? 9.6 : 8.8;

  ctx.fillStyle = avatar.outfitColor;
  ctx.beginPath();
  ctx.ellipse(-1, 0, shoulderRx, shoulderRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fabric weave pattern hints (Checks / Stripes)
  if (parts.pattern === 'CHECKS') {
    ctx.strokeStyle = avatar.accentColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-5, -8);
    ctx.lineTo(-5, 8);
    ctx.moveTo(2, -8);
    ctx.lineTo(2, 8);
    ctx.moveTo(-7, -3);
    ctx.lineTo(5, -3);
    ctx.moveTo(-7, 3);
    ctx.lineTo(5, 3);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (parts.pattern === 'STRIPES') {
    ctx.strokeStyle = avatar.accentColor;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-7, -5);
    ctx.lineTo(6, -5);
    ctx.moveTo(-7, 5);
    ctx.lineTo(6, 5);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Kasavu / Zari trim border
  ctx.strokeStyle = avatar.accentColor;
  ctx.lineWidth = parts.pattern === 'KASAVU_BORDER' ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.ellipse(-1, 0, shoulderRx, shoulderRy, 0, -Math.PI * 0.65, Math.PI * 0.65);
  ctx.stroke();

  // Outfit style shoulder drape
  if (parts.outfitStyle === 'KASAVU_SAREE' || parts.outfitStyle === 'PATTU_PAVADAI') {
    ctx.strokeStyle = avatar.accentColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-6, -8.5);
    ctx.lineTo(5.5, 8.5);
    ctx.stroke();
  } else if (parts.outfitStyle === 'MUNDU_SHIRT' || parts.outfitStyle === 'KURTA_SHAWL') {
    ctx.fillStyle = avatar.accentColor;
    ctx.fillRect(-5, -10.5, 4.5, 21);
  } else {
    ctx.fillStyle = avatar.accentColor;
    ctx.fillRect(-3.5, -10, 4, 20);
  }

  // Forward hands
  ctx.fillStyle = avatar.skinTone;
  ctx.beginPath();
  ctx.arc(8, -6.5, 3, 0, Math.PI * 2);
  ctx.arc(8, 6.5, 3, 0, Math.PI * 2);
  ctx.fill();

  // Seeker brass lantern held in right hand
  if (role === 'SEEKER') {
    const lit = !opts.isCounting;
    if (lit) {
      const glow = ctx.createRadialGradient(13, 7, 1, 13, 7, 14);
      glow.addColorStop(0, 'rgba(253, 224, 71, 0.7)');
      glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(13, 7, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(13, 7, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lit ? '#fde047' : '#a8a29e';
    ctx.beginPath();
    ctx.arc(13, 7, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head (subtle shape adjustment for SQUARE vs ROUND/OVAL)
  const headRx = parts.faceShape === 'ROUND' ? 7.9 : 7.5;
  const headRy = parts.faceShape === 'SQUARE' ? 8.1 : 7.6;
  ctx.fillStyle = avatar.skinTone;
  ctx.beginPath();
  ctx.ellipse(1.5, 0, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 14, 10, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Subtle forward eyes & facial hair cues when viewed top-down
  ctx.fillStyle = parts.eyeColor;
  ctx.beginPath();
  ctx.arc(6.6, -2.5, 0.95, 0, Math.PI * 2);
  ctx.arc(6.6, 2.5, 0.95, 0, Math.PI * 2);
  ctx.fill();

  if (parts.facialHair === 'BEARD' || parts.facialHair === 'STUBBLE') {
    ctx.strokeStyle = avatar.hairColor;
    ctx.globalAlpha = parts.facialHair === 'BEARD' ? 0.9 : 0.4;
    ctx.lineWidth = parts.facialHair === 'BEARD' ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.arc(1.5, 0, 7.1, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (parts.facialHair === 'MUSTACHE') {
    ctx.strokeStyle = avatar.hairColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(7.4, -2.4);
    ctx.lineTo(7.8, 0);
    ctx.lineTo(7.4, 2.4);
    ctx.stroke();
  }

  // Hair styles (top-down silhouette + back hair/bun/braid/pigtails/ponytail/bob/curly)
  ctx.fillStyle = avatar.hairColor;
  if (avatar.hairStyle === 'BUN') {
    ctx.beginPath();
    ctx.arc(-1, 0, 7.2, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-7.5, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.hairStyle === 'PONYTAIL') {
    ctx.beginPath();
    ctx.arc(-0.8, 0, 7.2, Math.PI * 0.44, Math.PI * 1.56);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-9.8, 0, 5.2, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = avatar.accentColor;
    ctx.beginPath();
    ctx.arc(-6.4, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = avatar.hairColor;
  } else if (avatar.hairStyle === 'BOB') {
    ctx.beginPath();
    ctx.arc(-0.6, 0, 8.2, Math.PI * 0.35, Math.PI * 1.65);
    ctx.fill();
  } else if (avatar.hairStyle === 'BRAID') {
    ctx.beginPath();
    ctx.arc(-0.5, 0, 7.3, Math.PI * 0.42, Math.PI * 1.58);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-9.5, 0, 5.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.hairStyle === 'PIGTAILS') {
    ctx.beginPath();
    ctx.arc(-0.8, 0, 7.2, Math.PI * 0.42, Math.PI * 1.58);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-7, -6.2, 4.2, 2.1, -0.35, 0, Math.PI * 2);
    ctx.ellipse(-7, 6.2, 4.2, 2.1, 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.hairStyle === 'CURLY') {
    for (const [cx, cy, r] of [
      [-4.5, -4, 3.6],
      [-6.5, 0, 3.8],
      [-4.5, 4, 3.6],
      [-1, -6.2, 3.3],
      [-1, 6.2, 3.3],
      [2, -5.2, 2.8],
      [2, 5.2, 2.8],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (avatar.hairStyle === 'KNOT') {
    ctx.beginPath();
    ctx.arc(-1, 0, 7, Math.PI * 0.48, Math.PI * 1.52);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-6.5, -2.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.hairStyle === 'WAVY') {
    ctx.beginPath();
    ctx.arc(-0.5, 0, 7.5, Math.PI * 0.38, Math.PI * 1.62);
    ctx.fill();
  } else if (avatar.hairStyle === 'PARTED') {
    ctx.beginPath();
    ctx.arc(-0.5, 0, 7.2, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
    ctx.fillRect(0, -6.5, 4, 3);
  } else {
    ctx.beginPath();
    ctx.arc(-1, 0, 7.1, Math.PI * 0.52, Math.PI * 1.48);
    ctx.fill();
  }

  // Accessories
  if (avatar.accessory === 'JASMINE') {
    ctx.strokeStyle = '#fefce8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(-4.5, 0, 4.5, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-8.5, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.accessory === 'GOLD_STUDS') {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(1.5, -8.3, 1.7, 0, Math.PI * 2);
    ctx.arc(1.5, 8.3, 1.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.accessory === 'BINDI_MARK') {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(6.6, 0, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.accessory === 'HEADBAND') {
    ctx.strokeStyle = opts.isSelf ? '#ef4444' : avatar.accentColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(1.5, 0, 6.9, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
  } else if (avatar.accessory === 'MUNDH_CAP') {
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = avatar.accentColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (avatar.accessory === 'TILAK') {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(6.2, 0, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyewear (explicit eyewear field or legacy accessory === 'GLASSES')
  if (parts.eyewear === 'ROUND_SPECS') {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(6.5, -2.5, 2, 0, Math.PI * 2);
    ctx.arc(6.5, 2.5, 2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (parts.eyewear === 'SUN_SHADES') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(5.2, -4.8, 2.8, 3.8, 0.8);
    ctx.roundRect(5.2, 1.0, 2.8, 3.8, 0.8);
    ctx.fill();
    ctx.stroke();
  } else if (parts.eyewear === 'HALF_RIM') {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(6.5, -2.5, 2, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.arc(6.5, 2.5, 2, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
  }

  // Subtle highlight ring for local player
  if (opts.isSelf) {
    ctx.strokeStyle = role === 'SEEKER' ? '#fca5a5' : '#6ee7b7';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}
