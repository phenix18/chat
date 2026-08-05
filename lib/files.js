// Types de fichiers acceptés, regroupés par catégorie pour l'icône et
// l'aperçu côté client. La validation du type se fait sur le MIME envoyé
// par le navigateur ET sur l'extension, pour limiter les faux positifs.
export const CATEGORIES = {
  word: {
    label: 'Document Word',
    mimes: [
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    extensions: ['.doc', '.docx'],
  },
  pdf: {
    label: 'PDF',
    mimes: ['application/pdf'],
    extensions: ['.pdf'],
  },
  image: {
    label: 'Image',
    mimes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    extensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
  },
  audio: {
    label: 'Audio',
    mimes: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/webm'],
    extensions: ['.mp3', '.wav', '.ogg', '.m4a', '.weba'],
  },
  video: {
    label: 'Vidéo',
    mimes: ['video/mp4', 'video/webm', 'video/quicktime'],
    extensions: ['.mp4', '.webm', '.mov'],
  },
};

export const ALL_ALLOWED_MIMES = Object.values(CATEGORIES).flatMap((c) => c.mimes);
export const ACCEPT_ATTRIBUTE = Object.values(CATEGORIES)
  .flatMap((c) => [...c.mimes, ...c.extensions])
  .join(',');

export function categoryFor(mimeType) {
  for (const [key, cat] of Object.entries(CATEGORIES)) {
    if (cat.mimes.includes(mimeType)) return key;
  }
  return 'other';
}

export function isAllowedFile(filename, mimeType) {
  const ext = ('.' + (filename.split('.').pop() || '')).toLowerCase();
  for (const cat of Object.values(CATEGORIES)) {
    if (cat.mimes.includes(mimeType) || cat.extensions.includes(ext)) return true;
  }
  return false;
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}
