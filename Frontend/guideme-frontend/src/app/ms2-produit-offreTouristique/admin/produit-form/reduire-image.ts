/** Taille d'envoi : suffisante pour une photo de catalogue, bien sous la limite de MS2 (5 Mo). */
const COTE_MAX = 1600;
const LEGER = 1024 * 1024;

/** Réduit les grandes photos (téléphone) en JPEG avant l'envoi. */
export async function reduireImage(fichier: File): Promise<File> {
  if (fichier.size <= LEGER && /^image\/(jpeg|png|webp)$/.test(fichier.type)) return fichier;

  const image = await createImageBitmap(fichier).catch(() => {
    throw new Error('Ce fichier n’est pas une image lisible. Choisissez une photo JPG, JPEG, PNG, WebP, GIF, BMP ou AVIF (le format HEIC n’est pas pris en charge).');
  });
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  const ctx = toile.getContext('2d')!;
  ctx.fillStyle = '#fff'; // le JPEG n'a pas de transparence
  ctx.fillRect(0, 0, toile.width, toile.height);
  ctx.drawImage(image, 0, 0, toile.width, toile.height);
  image.close();

  const blob = await new Promise<Blob | null>((resolve) => toile.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Impossible de réduire cette image.');
  return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
}
