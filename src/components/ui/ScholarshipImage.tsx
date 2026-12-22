import { useEffect, useState } from 'react';
import { ScholarshipEmblem } from './ScholarshipEmblem';

export interface ScholarshipPhoto { src: string; about: string; author: string; license: string; page: string; position?: string }
interface Source { name: string; country: string; organization?: string; region?: string; officialUrl?: string }

const THUMB = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/';
const FILE = 'https://commons.wikimedia.org/wiki/File:';
const photo = (folder: string, file: string, about: string, author: string, license: string, position?: string): ScholarshipPhoto =>
  ({ src: `${THUMB}${folder}/${encodeURIComponent(file)}/500px-${encodeURIComponent(file)}`, page: FILE + encodeURIComponent(file), about, author, license, position });

/** Freely licensed photos of the university or the body behind each programme. Add a line here for another scholarship. */
const PHOTOS: [RegExp, ScholarshipPhoto][] = [
  [/erasmus/i, photo('1/1e', 'Berlaymont_building_(DSCF7542-DSCF7548).jpg', 'Trụ sở Ủy ban Châu Âu, Brussels', 'Trougnouf (Benoit Brummer)', 'CC BY 4.0', '78% 50%')],
  [/\bdaad\b/i, photo('f/f4', 'DAAD_Haupthaus_in_Bonn_mit_Fahnen.jpg', 'Trụ sở DAAD, Bonn', 'Thomas Pankau', 'CC BY-SA 4.0', '100% 30%')],
  [/cambridge/i, photo('4/46', 'Kings_College_Cambridge_Chapel_from_the_river.jpg', "Nhà nguyện King's College, Đại học Cambridge", 'Martinvl', 'CC BY-SA 4.0', '50% 42%')],
  [/fulbright/i, photo('f/fd', 'Exterior_of_the_United_States_Department_of_State_Harry_S._Truman_Building,_Washington,_D.C.,_spring_2024_-_15.jpg', 'Bộ Ngoại giao Hoa Kỳ, Washington', 'U.S. Department of State', 'Public domain', '40% 50%')],
  [/chevening/i, photo('7/7c', "Foreign_Office_across_St_James's_Park_lake_-_geograph.org.uk_-_379853.jpg", 'Bộ Ngoại giao Anh, London', 'David Hawgood', 'CC BY-SA 2.0', '40% 30%')],
  [/\bmext\b/i, photo('3/3c', 'Former_Monbushō_Ministry_of_Education,_Culture,_Sports,_Science_and_Technology_building_2010.jpg', 'Tòa nhà cũ của Bộ Giáo dục Nhật Bản (MEXT), Tokyo', 'Wiiii', 'CC BY-SA 3.0', '60% 50%')],
  [/eiffel/i, photo('a/a8', 'Tour_Eiffel_Wikimedia_Commons.jpg', 'Tháp Eiffel, Paris', 'Benh LIEU SONG', 'Public domain', '50% 55%')],
  [/australia awards/i, photo('5/55', 'Parliament_House,_Canberra_-_front_exterior.jpg', 'Tòa nhà Quốc hội Úc, Canberra', 'Joseph Fox', 'CC BY-SA 3.0', '50% 32%')],
];
export const photoOf = ({ name, organization = '' }: Pick<Source, 'name' | 'organization'>): ScholarshipPhoto | undefined =>
  PHOTOS.find(([pattern]) => pattern.test(`${name} ${organization}`))?.[1];

/** The icon that the provider's own website uses. */
const siteIcon = (url = ''): string | undefined => {
  try { return `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(new URL(url).hostname)}`; }
  catch { return undefined; }
};

/** Photo of the programme or university; without one, the official website's icon; without that, our own drawing. */
export function ScholarshipImage({ scholarship, className = 'h-11 w-11' }: { scholarship: Source; className?: string }) {
  const found = photoOf(scholarship);
  const icon = siteIcon(scholarship.officialUrl);
  const [failed, setFailed] = useState<string[]>([]);
  useEffect(() => setFailed([]), [found?.src, icon]);
  const fail = (src: string) => setFailed((current) => [...current, src]);
  const frame = `shrink-0 rounded-lg border border-ink-200/80 ${className}`;

  if (found && !failed.includes(found.src)) {
    return <img src={found.src} alt="" loading="lazy" title={`${found.about}. Ảnh: ${found.author}, ${found.license}`} onError={() => fail(found.src)} style={{ objectPosition: found.position }} className={`${frame} object-cover`} />;
  }
  if (icon && !failed.includes(icon)) {
    // A site without an icon gets a blurry 16 px globe back instead of an error.
    return <img src={icon} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => fail(icon)} onLoad={(event) => { if (event.currentTarget.naturalWidth <= 16) fail(icon); }} className={`${frame} bg-white object-contain p-1.5`} />;
  }
  return <ScholarshipEmblem scholarship={scholarship} className={className} />;
}

/** Creative Commons asks for the author and the licence to be shown with the photo. */
export function PhotoCredit({ scholarship }: { scholarship: Pick<Source, 'name' | 'organization'> }) {
  const found = photoOf(scholarship);
  if (!found) return null;
  return <>Ảnh: <a href={found.page} target="_blank" rel="noopener noreferrer" className="underline">{found.about}</a>, {found.author}, {found.license}</>;
}
