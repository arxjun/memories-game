import React, { useEffect, useState } from 'react';
import { KERALA_MAPS } from '../game/maps';
import {
  OLD_TRIVANDRUM_PHOTOS,
  OldTrivandrumPhoto,
  UnlockedMemoryRecord,
  getPhotoImageUrl,
} from '../game/trivandrumMemories';

interface OldTrivandrumAlbumModalProps {
  unlockedMemories: Record<string, UnlockedMemoryRecord>;
  initialPhotoId?: string | null;
  onClose: () => void;
}

export const OldTrivandrumAlbumModal: React.FC<OldTrivandrumAlbumModalProps> = ({
  unlockedMemories,
  initialPhotoId = null,
  onClose,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'UNLOCKED' | 'LOCKED'>('ALL');
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(() => {
    if (initialPhotoId && unlockedMemories[initialPhotoId]) {
      return initialPhotoId;
    }
    return null;
  });
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (selectedPhotoId) {
          setSelectedPhotoId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPhotoId, onClose]);

  const unlockedCount = OLD_TRIVANDRUM_PHOTOS.filter((p) => Boolean(unlockedMemories[p.id])).length;
  const totalCount = OLD_TRIVANDRUM_PHOTOS.length;
  const progressPct = Math.round((unlockedCount / totalCount) * 100);

  const visiblePhotos = OLD_TRIVANDRUM_PHOTOS.filter((p) => {
    const isUnlocked = Boolean(unlockedMemories[p.id]);
    if (filter === 'UNLOCKED') return isUnlocked;
    if (filter === 'LOCKED') return !isUnlocked;
    return true;
  });

  const selectedPhoto: OldTrivandrumPhoto | null = selectedPhotoId
    ? OLD_TRIVANDRUM_PHOTOS.find((p) => p.id === selectedPhotoId) ?? null
    : null;
  const selectedRecord = selectedPhoto ? unlockedMemories[selectedPhoto.id] : undefined;

  const unlockedPhotosList = OLD_TRIVANDRUM_PHOTOS.filter((p) => Boolean(unlockedMemories[p.id]));
  const selectedUnlockedIndex = selectedPhoto
    ? unlockedPhotosList.findIndex((p) => p.id === selectedPhoto.id)
    : -1;

  const mapTitleFor = (mapId: string) =>
    KERALA_MAPS.find((m) => m.id === mapId)?.name ?? 'Kerala Compound';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Old Trivandrum Photo Memories Album"
    >
      <div className="w-full max-w-4xl max-h-[90vh] rounded-xl bg-[#1D1510] border border-amber-200/20 p-5 sm:p-6 md:p-7 text-[#F6EFE4] shadow-2xl flex flex-col gap-4 overflow-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-amber-200/12 pb-4 shrink-0">
          <div className="space-y-1">
            <div className="text-xs tracking-[0.18em] uppercase text-[#F5B041] font-medium">
              Kalikkalam Heritage Archive · Thiruvananthapuram
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F6EFE4]">
              Old Trivandrum Photo Memories
            </h2>
            <p className="text-xs sm:text-sm text-[#CFC2B0]">
              Explore glowing brass photo pedestals beside iconic compound landmarks during gameplay to restore these vintage 1950s–60s prints.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="self-start min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>

        {/* Collection Progress + Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex-1 max-w-sm space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#D8C9B5] tabular-nums">
              <span>Restored Prints</span>
              <span className="font-mono font-semibold text-[#F5B041]">
                {unlockedCount} / {totalCount} ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#B45309] via-[#E09F3E] to-[#FDE68A] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div
            className="inline-flex items-center p-1 bg-[#140E0A] border border-amber-200/12 rounded-lg self-start"
            role="group"
            aria-label="Filter photos"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedPhotoId(null);
                setFilter('ALL');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                filter === 'ALL'
                  ? 'bg-[#E09F3E] text-[#140F0B]'
                  : 'text-[#C8BCA9] hover:text-[#F6EFE4]'
              }`}
            >
              All ({totalCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedPhotoId(null);
                setFilter('UNLOCKED');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                filter === 'UNLOCKED'
                  ? 'bg-[#E09F3E] text-[#140F0B]'
                  : 'text-[#C8BCA9] hover:text-[#F6EFE4]'
              }`}
            >
              Unlocked ({unlockedCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedPhotoId(null);
                setFilter('LOCKED');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                filter === 'LOCKED'
                  ? 'bg-[#E09F3E] text-[#140F0B]'
                  : 'text-[#C8BCA9] hover:text-[#F6EFE4]'
              }`}
            >
              Locked ({totalCount - unlockedCount})
            </button>
          </div>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-4">
          {unlockedCount === totalCount && !selectedPhoto && (
            <div className="px-4 py-3 rounded-lg bg-emerald-500/12 border border-emerald-400/35 text-xs sm:text-sm text-emerald-100">
              Complete Archive Restored — all 5 Old Trivandrum childhood memories have been recovered across the compounds.
            </div>
          )}

          {selectedPhoto && selectedRecord ? (
            /* Accession Detail View */
            <div className="rounded-xl bg-[#150F0B] border border-amber-200/18 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPhotoId(null)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap"
                >
                  Back to Photo Album
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedUnlockedIndex <= 0}
                    onClick={() => {
                      const prev = unlockedPhotosList[selectedUnlockedIndex - 1];
                      if (prev) setSelectedPhotoId(prev.id);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-35 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      selectedUnlockedIndex < 0 ||
                      selectedUnlockedIndex >= unlockedPhotosList.length - 1
                    }
                    onClick={() => {
                      const next = unlockedPhotosList[selectedUnlockedIndex + 1];
                      if (next) setSelectedPhotoId(next.id);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-35 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Next
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 rounded-lg overflow-hidden border border-amber-200/20 bg-[#0F0A07] p-2 shadow-xl">
                  <div className="relative aspect-[4/3] w-full rounded overflow-hidden bg-[#261B13]">
                    {failedImages[selectedPhoto.id] ? (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#2B1F16] to-[#17110C] text-[#D8C9B5]">
                        <span className="font-mono text-xs text-[#F5B041] mb-1">
                          {selectedPhoto.accessionCode}
                        </span>
                        <span className="font-display text-lg font-semibold">
                          {selectedPhoto.title}
                        </span>
                      </div>
                    ) : (
                      <img
                        src={getPhotoImageUrl(selectedPhoto)}
                        alt={`${selectedPhoto.title} (${selectedPhoto.era})`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [selectedPhoto.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 flex flex-col gap-3.5">
                  <div>
                    <div className="text-[11px] font-mono tracking-widest uppercase text-[#B8A895]">
                      {selectedPhoto.accessionCode} · {selectedPhoto.era}
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F6EFE4] mt-1">
                      {selectedPhoto.title}
                    </h3>
                    <p className="text-sm font-medium text-[#F5B041] mt-0.5">
                      {selectedPhoto.malayalamTitle}
                    </p>
                  </div>

                  <p className="text-sm text-[#DDD0BE] leading-relaxed border-t border-b border-white/10 py-3">
                    {selectedPhoto.caption}
                  </p>

                  <dl className="space-y-2 text-xs">
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[#A89F8F]">Historic Precinct</dt>
                      <dd className="text-[#F6EFE4] font-medium text-right">
                        {selectedPhoto.district}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[#A89F8F]">Discovered At</dt>
                      <dd className="text-emerald-300 font-medium text-right">
                        {selectedRecord.foundSpotName} ({mapTitleFor(selectedRecord.foundOnMapId)})
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[#A89F8F]">Unlocked On</dt>
                      <dd className="text-[#D8C9B5] font-mono tabular-nums text-right">
                        {new Date(selectedRecord.unlockedAt).toLocaleDateString()}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          ) : visiblePhotos.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#B8A895]">
              {filter === 'UNLOCKED'
                ? 'No Old Trivandrum photos unlocked yet. Step up to glowing brass photo frames near iconic landmarks during any match!'
                : 'Every photo in the Old Trivandrum archive has been unlocked!'}
            </div>
          ) : (
            /* Album Grid */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visiblePhotos.map((photo) => {
                const record = unlockedMemories[photo.id];
                const isUnlocked = Boolean(record);

                if (!isUnlocked) {
                  return (
                    <div
                      key={photo.id}
                      className="rounded-xl bg-[#150F0B] border border-white/10 p-3 flex flex-col gap-3 opacity-85"
                    >
                      <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-gradient-to-br from-[#231912] via-[#18110C] to-[#110C09] border border-amber-200/10 flex flex-col items-center justify-center p-4 text-center">
                        <svg
                          viewBox="0 0 24 24"
                          className="w-8 h-8 text-[#B48A5A]/75 mb-2"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                        >
                          <rect x="4" y="10" width="16" height="10" rx="2" />
                          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                        </svg>
                        <div className="text-[11px] font-mono tracking-widest uppercase text-[#B8A895]">
                          {photo.accessionCode}
                        </div>
                        <div className="text-xs font-semibold text-[#E2D5C3] mt-1">
                          Unrecovered Print · {photo.era}
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col justify-between gap-1.5 px-0.5">
                        <div>
                          <div className="text-xs font-semibold text-[#D6C6B2]">
                            {photo.district}
                          </div>
                          <p className="text-[11px] text-[#A89F8F] leading-relaxed mt-1">
                            {photo.unlockHint}
                          </p>
                        </div>
                        <div className="text-[11px] text-[#8E7F6F] pt-1 border-t border-white/8">
                          Locked Memory
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setSelectedPhotoId(photo.id)}
                    className="group text-left rounded-xl bg-[#16100B] border border-amber-200/20 hover:border-[#F5B041] p-3 flex flex-col gap-3 transition-colors cursor-pointer"
                  >
                    <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#261B13]">
                      {failedImages[photo.id] ? (
                        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-[#D8C9B5]">
                          <span className="font-mono text-[10px] text-[#F5B041]">
                            {photo.accessionCode}
                          </span>
                          <span className="font-display text-sm font-semibold mt-1">
                            {photo.title}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={getPhotoImageUrl(photo)}
                          alt={`${photo.title} (${photo.era})`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [photo.id]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                      )}
                    </div>

                    <div className="flex-1 flex flex-col justify-between gap-1.5 px-0.5">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#B8A895]">
                          <span>{photo.era}</span>
                          <span className="text-emerald-400 font-sans font-semibold">
                            Restored
                          </span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[#F6EFE4] mt-0.5 leading-snug">
                          {photo.title}
                        </h3>
                        <p className="text-[11px] text-[#F5B041] truncate">
                          {photo.malayalamTitle}
                        </p>
                      </div>
                      <div className="text-[11px] text-[#B8A895] pt-1.5 border-t border-white/8 truncate">
                        Found at {record.foundSpotName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
