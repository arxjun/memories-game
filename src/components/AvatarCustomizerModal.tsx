import React, { useEffect, useRef, useState } from 'react';
import {
  ACCENT_COLORS,
  ACCESSORIES,
  AVATAR_GENDERS,
  AVATAR_PRESETS,
  BACK_GEARS,
  EYEBROW_STYLES,
  EYEWEAR_STYLES,
  EYE_COLORS,
  EYE_STYLES,
  EXPRESSIONS,
  FABRIC_PATTERNS,
  FACE_SHAPES,
  FACIAL_HAIRS,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_COLORS,
  OUTFIT_STYLES,
  SKIN_TONES,
  createDefaultAvatarForGender,
  randomizeAvatarConfig,
  resolveAvatarParts,
} from '../game/avatar';
import { drawTopDownAvatar } from '../game/avatarRenderer';
import { AvatarConfig, AvatarGender, PlayerRole } from '../game/types';
import { AvatarPreview } from './AvatarPreview';

interface AvatarCustomizerModalProps {
  avatar: AvatarConfig;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  onChangeAvatar: (next: AvatarConfig) => void;
  onClose: () => void;
}

type StudioTab = 'FACE' | 'HAIR' | 'ATTIRE';

export const AvatarCustomizerModal: React.FC<AvatarCustomizerModalProps> = ({
  avatar,
  playerName,
  onChangePlayerName,
  onChangeAvatar,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('FACE');
  const [previewRole, setPreviewRole] = useState<PlayerRole>('HIDER');
  const [previewTurnOffset, setPreviewTurnOffset] = useState<number>(0);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const parts = resolveAvatarParts(avatar);

  // Live top-down canvas preview matching exact in-game character appearance
  useEffect(() => {
    let rafId = 0;
    const renderLoop = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const t = now * 0.001;
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          // Courtyard laterite stone floor tile preview
          ctx.fillStyle = '#241B14';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.strokeStyle = 'rgba(214, 196, 172, 0.14)';
          ctx.lineWidth = 1;
          ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

          ctx.save();
          ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
          const gentleAngle = autoSpin
            ? -Math.PI * 0.35 + t * 1.15
            : -Math.PI * 0.35 + previewTurnOffset + Math.sin(t * 1.4) * 0.18;
          drawTopDownAvatar(ctx, gentleAngle, previewRole, avatar, {
            isSelf: true,
            scale: 1.85,
          });
          ctx.restore();
        }
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, [avatar, previewRole, previewTurnOffset, autoSpin]);

  const handleSelectGender = (gender: AvatarGender) => {
    const def = createDefaultAvatarForGender(gender);
    onChangeAvatar({
      ...avatar,
      gender,
      hairStyle: def.hairStyle,
      outfitStyle: def.outfitStyle,
      eyebrowStyle: def.eyebrowStyle,
      faceShape: def.faceShape,
      facialHair: gender === 'MALE' ? avatar.facialHair ?? 'NONE' : 'NONE',
      accessory: avatar.accessory === 'NONE' ? def.accessory : avatar.accessory,
    });
  };

  const handleSelectPreset = (presetId: AvatarConfig['preset']) => {
    const preset = AVATAR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChangeAvatar({
      ...avatar,
      preset: preset.id,
      outfitColor: preset.defaultOutfit,
      accentColor: preset.defaultAccent,
      hairStyle: preset.defaultHairStyle,
      accessory: preset.defaultAccessory,
      outfitStyle: preset.defaultOutfitStyle,
      pattern: preset.defaultPattern,
      eyewear: preset.defaultEyewear,
      backGear: preset.defaultBackGear,
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-xl bg-[#211913] border border-amber-200/18 p-4 sm:p-6 text-[#F6EFE4] shadow-2xl flex flex-col gap-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/12 pb-4">
          <div>
            <p className="text-xs text-[#B8A895]">Kalikkalam Kerala Character Studio</p>
            <h2 className="font-display text-2xl font-bold">Customize Avatar</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeAvatar(randomizeAvatarConfig(avatar.gender))}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#16100C] border border-amber-200/20 hover:border-[#E09F3E] text-xs font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap"
            >
              Randomize
            </button>
            <button
              type="button"
              onClick={() => onChangeAvatar(createDefaultAvatarForGender(avatar.gender))}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#16100C] border border-amber-200/12 hover:border-amber-200/30 text-xs font-semibold text-[#C8BCA9] cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#111914] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              Save &amp; Close
            </button>
          </div>
        </div>

        {/* Top Dual Live Preview (Portrait + Top-Down In-Game Sprite + Turntable) */}
        <div className="flex flex-col md:flex-row items-center gap-5 rounded-xl bg-[#16100C] border border-white/10 p-4">
          <div className="flex items-center gap-3.5 shrink-0">
            <div className="flex flex-col items-center gap-1.5">
              <AvatarPreview avatar={avatar} size={96} className="ring-2 ring-[#E09F3E]/40" />
              <span className="text-[10px] font-medium text-[#B8A895]">Portrait</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <canvas
                ref={canvasRef}
                width={96}
                height={96}
                className="w-24 h-24 rounded-xl border border-amber-200/20 bg-[#241B14]"
              />
              <div className="flex items-center gap-1">
                <div className="inline-flex items-center p-0.5 rounded-md bg-[#211913] border border-white/10">
                  <button
                    type="button"
                    onClick={() => setPreviewRole('HIDER')}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      previewRole === 'HIDER' ? 'bg-emerald-500 text-[#111914]' : 'text-[#A89F8F]'
                    }`}
                  >
                    Hider
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewRole('SEEKER')}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      previewRole === 'SEEKER' ? 'bg-amber-400 text-[#111914]' : 'text-[#A89F8F]'
                    }`}
                  >
                    Seeker
                  </button>
                </div>
                <button
                  type="button"
                  title="Turn character 45°"
                  aria-label="Rotate character preview"
                  onClick={() => {
                    setAutoSpin(false);
                    setPreviewTurnOffset((v) => v + Math.PI * 0.5);
                  }}
                  className="px-1.5 py-0.5 rounded bg-[#211913] border border-white/10 hover:border-[#E09F3E] text-[10px] text-[#E09F3E] cursor-pointer"
                >
                  ↻
                </button>
                <button
                  type="button"
                  onClick={() => setAutoSpin((s) => !s)}
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                    autoSpin
                      ? 'bg-[#E09F3E] border-[#E09F3E] text-[#111914]'
                      : 'bg-[#211913] border-white/10 text-[#A89F8F]'
                  }`}
                >
                  Spin
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 w-full flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[160px]">
                <label className="block text-[11px] font-semibold text-[#A89F8F] mb-1">
                  Player Name
                </label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  maxLength={18}
                  placeholder="Player name"
                  className="w-full px-3 py-2 rounded-lg bg-[#1B140E] border border-white/15 text-xs font-medium text-[#F4EDE0] focus:outline-none focus:border-[#E09F3E]"
                />
              </div>

              <div>
                <div className="text-[11px] font-semibold text-[#A89F8F] mb-1">Gender</div>
                <div className="inline-flex items-center p-1 bg-[#1B140E] border border-white/10 rounded-lg">
                  {AVATAR_GENDERS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleSelectGender(g.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        avatar.gender === g.id
                          ? 'bg-[#E09F3E] text-[#111914]'
                          : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <p className="text-xs text-[#C8BCA9] leading-relaxed">
              Customize face, eyewear, hairstyles, ornaments, custom palette colors, and back carry gear — synced across portraits, 2D sprites, and 3D character models.
            </p>
          </div>
        </div>

        {/* Category Tabs */}
        <div
          className="grid grid-cols-3 gap-1.5 p-1 bg-[#16100C] border border-amber-200/12 rounded-xl"
          role="tablist"
          aria-label="Avatar customization sections"
        >
          {(
            [
              { id: 'FACE', label: 'Face & Eyewear' },
              { id: 'HAIR', label: 'Hair & Ornaments' },
              { id: 'ATTIRE', label: 'Attire, Colors & Pack' },
            ] as { id: StudioTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`py-2.5 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#E09F3E] text-[#111914]'
                  : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Face, Expression & Eyewear */}
        {activeTab === 'FACE' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Face Shape</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FACE_SHAPES.map((fs) => (
                    <button
                      key={fs.id}
                      type="button"
                      onClick={() => onChangeAvatar({ ...avatar, faceShape: fs.id })}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        parts.faceShape === fs.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {fs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Expression</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EXPRESSIONS.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => onChangeAvatar({ ...avatar, expression: ex.id })}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        parts.expression === ex.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Eye Style</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EYE_STYLES.map((es) => (
                    <button
                      key={es.id}
                      type="button"
                      onClick={() => onChangeAvatar({ ...avatar, eyeStyle: es.id })}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        parts.eyeStyle === es.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {es.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Eyewear</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EYEWEAR_STYLES.map((ew) => (
                    <button
                      key={ew.id}
                      type="button"
                      onClick={() =>
                        onChangeAvatar({
                          ...avatar,
                          eyewear: ew.id,
                          accessory: avatar.accessory === 'GLASSES' && ew.id === 'NONE' ? 'NONE' : avatar.accessory,
                        })
                      }
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        parts.eyewear === ew.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {ew.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Eyebrows</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {EYEBROW_STYLES.map((eb) => (
                    <button
                      key={eb.id}
                      type="button"
                      onClick={() => onChangeAvatar({ ...avatar, eyebrowStyle: eb.id })}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-center ${
                        parts.eyebrowStyle === eb.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {eb.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Facial Hair</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FACIAL_HAIRS.map((fh) => (
                    <button
                      key={fh.id}
                      type="button"
                      onClick={() => onChangeAvatar({ ...avatar, facialHair: fh.id })}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        parts.facialHair === fh.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {fh.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Skin Complexion</div>
                <div className="flex flex-wrap items-center gap-2">
                  {SKIN_TONES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      title={st.label}
                      aria-label={`Skin tone ${st.label}`}
                      onClick={() => onChangeAvatar({ ...avatar, skinTone: st.hex })}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                        avatar.skinTone.toLowerCase() === st.hex.toLowerCase()
                          ? 'border-[#E09F3E] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: st.hex }}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1 text-[10px] text-[#C8BCA9] ml-1 cursor-pointer">
                    <span>Custom</span>
                    <input
                      type="color"
                      aria-label="Custom skin tone color"
                      value={avatar.skinTone}
                      onChange={(e) => onChangeAvatar({ ...avatar, skinTone: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Eye Color</div>
                <div className="flex flex-wrap items-center gap-2">
                  {EYE_COLORS.map((ec) => (
                    <button
                      key={ec.id}
                      type="button"
                      title={ec.label}
                      aria-label={`Eye color ${ec.label}`}
                      onClick={() => onChangeAvatar({ ...avatar, eyeColor: ec.hex })}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                        parts.eyeColor.toLowerCase() === ec.hex.toLowerCase()
                          ? 'border-[#E09F3E] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: ec.hex }}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1 text-[10px] text-[#C8BCA9] ml-1 cursor-pointer">
                    <span>Custom</span>
                    <input
                      type="color"
                      aria-label="Custom eye color"
                      value={parts.eyeColor}
                      onChange={(e) => onChangeAvatar({ ...avatar, eyeColor: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Hair & Ornaments */}
        {activeTab === 'HAIR' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Hair Style</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {HAIR_STYLES.map((hs) => (
                    <button
                      key={hs.id}
                      type="button"
                      onClick={() => onChangeAvatar({ ...avatar, hairStyle: hs.id })}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        avatar.hairStyle === hs.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {hs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Ornaments &amp; Headgear</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ACCESSORIES.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() =>
                        onChangeAvatar({
                          ...avatar,
                          accessory: acc.id,
                          eyewear: acc.id === 'GLASSES' ? 'ROUND_SPECS' : parts.eyewear,
                        })
                      }
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        avatar.accessory === acc.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-[#A89F8F]">Hair Shade</div>
              <div className="flex flex-wrap items-center gap-2">
                {HAIR_COLORS.map((hc) => (
                  <button
                    key={hc.id}
                    type="button"
                    title={hc.label}
                    aria-label={`Hair color ${hc.label}`}
                    onClick={() => onChangeAvatar({ ...avatar, hairColor: hc.hex })}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                      avatar.hairColor.toLowerCase() === hc.hex.toLowerCase()
                        ? 'border-[#E09F3E] scale-110'
                        : 'border-white/25'
                    }`}
                    style={{ backgroundColor: hc.hex }}
                  />
                ))}
                <label className="inline-flex items-center gap-1 text-[10px] text-[#C8BCA9] ml-1 cursor-pointer">
                  <span>Custom</span>
                  <input
                    type="color"
                    aria-label="Custom hair color"
                    value={avatar.hairColor}
                    onChange={(e) => onChangeAvatar({ ...avatar, hairColor: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Kerala Attire, Custom Palette & Back Pack */}
        {activeTab === 'ATTIRE' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#A89F8F]">Quick Character Presets</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AVATAR_PRESETS.map((p) => {
                  const active = avatar.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPreset(p.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2A2018] border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9] hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0 pr-1">
                        <div className="text-xs font-semibold truncate">{p.label}</div>
                        <div className="text-[10px] text-[#A89F8F] truncate">{p.subtitle}</div>
                      </div>
                      <span
                        className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                        style={{ backgroundColor: p.defaultOutfit }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Attire Silhouette</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {OUTFIT_STYLES.map((os) => (
                    <button
                      key={os.id}
                      type="button"
                      onClick={() => onChangeAvatar({ ...avatar, outfitStyle: os.id })}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        parts.outfitStyle === os.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {os.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Handloom Weave Pattern</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FABRIC_PATTERNS.map((fp) => (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() => onChangeAvatar({ ...avatar, pattern: fp.id })}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                        parts.pattern === fp.id
                          ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                      }`}
                    >
                      {fp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Back Gear / Carry Pack */}
            <div className="space-y-2 pt-1 border-t border-white/10">
              <div className="text-xs font-semibold text-[#A89F8F]">Back Gear &amp; Carry Pack</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {BACK_GEARS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onChangeAvatar({ ...avatar, backGear: bg.id })}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer text-left ${
                      parts.backGear === bg.id
                        ? 'bg-[#E09F3E]/20 border-[#E09F3E] text-[#F4EDE0]'
                        : 'bg-[#17110C] border-amber-200/12 text-[#C8BCA9]'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Garment Base Color</div>
                <div className="flex flex-wrap items-center gap-2">
                  {OUTFIT_COLORS.map((oc) => (
                    <button
                      key={oc.id}
                      type="button"
                      title={oc.label}
                      aria-label={`Outfit color ${oc.label}`}
                      onClick={() => onChangeAvatar({ ...avatar, outfitColor: oc.hex })}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                        avatar.outfitColor.toLowerCase() === oc.hex.toLowerCase()
                          ? 'border-[#E09F3E] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: oc.hex }}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1 text-[10px] text-[#C8BCA9] ml-1 cursor-pointer">
                    <span>Custom</span>
                    <input
                      type="color"
                      aria-label="Custom garment base color"
                      value={avatar.outfitColor}
                      onChange={(e) => onChangeAvatar({ ...avatar, outfitColor: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A89F8F]">Kasavu / Zari Accent</div>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_COLORS.map((ac) => (
                    <button
                      key={ac.id}
                      type="button"
                      title={ac.label}
                      aria-label={`Accent color ${ac.label}`}
                      onClick={() => onChangeAvatar({ ...avatar, accentColor: ac.hex })}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                        avatar.accentColor.toLowerCase() === ac.hex.toLowerCase()
                          ? 'border-[#E09F3E] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: ac.hex }}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1 text-[10px] text-[#C8BCA9] ml-1 cursor-pointer">
                    <span>Custom</span>
                    <input
                      type="color"
                      aria-label="Custom accent trim color"
                      value={avatar.accentColor}
                      onChange={(e) => onChangeAvatar({ ...avatar, accentColor: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
