import { useEffect, useState } from 'react';
import type { CharacterCategory, ImagineStyle } from '../types/story';
import { getCharacterPortraitDataUrl } from '../utils/characterAvatarArt';

interface CharacterPortraitProps {
  characterId?: string;
  name: string;
  category?: CharacterCategory;
  image?: string;
  imagineStyle?: ImagineStyle;
  subtitle?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'card';
}

export function CharacterPortrait({
  characterId,
  name,
  category,
  image,
  imagineStyle = 'velvet_noir',
  subtitle,
  className = '',
}: CharacterPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [image]);

  const fallbackPortrait = getCharacterPortraitDataUrl({
    id: characterId,
    name: name || 'AI STORY',
    category,
    imagineStyle,
  });

  const resolvedSrc = !imgFailed && image && image.trim() ? image.trim() : fallbackPortrait;
  const posClass = /\b(absolute|fixed|sticky|static)\b/.test(className) ? '' : 'relative';

  return (
    <div className={`${posClass} overflow-hidden bg-[#13111C] select-none ${className}`}>
      <img
        src={resolvedSrc}
        alt={`${name}${subtitle ? ` — ${subtitle}` : ''}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => {
          if (!imgFailed) {
            setImgFailed(true);
          }
        }}
        className="w-full h-full object-cover object-[50%_20%] block"
      />
    </div>
  );
}
