const CLOUD_API_ORIGIN_KEY = 'toddler-cloud-api-origin-v1';

const LOCAL_HOST_PATTERN = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|localhost)/i;

function normalizeOrigin(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }
  const protocol = LOCAL_HOST_PATTERN.test(cleaned) ? 'http://' : 'https://';
  return `${protocol}${cleaned}`;
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

export function getCloudApiOrigin(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(CLOUD_API_ORIGIN_KEY);
      if (saved && saved.trim()) {
        return normalizeOrigin(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }
  const envBase = (import.meta.env?.VITE_API_BASE_URL as string | undefined) || '';
  return normalizeOrigin(envBase);
}

export function setCloudApiOrigin(origin: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = normalizeOrigin(origin);
    if (cleaned) {
      window.localStorage.setItem(CLOUD_API_ORIGIN_KEY, cleaned);
    } else {
      window.localStorage.removeItem(CLOUD_API_ORIGIN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function buildApiUrl(apiPath: string): string {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const origin = getCloudApiOrigin();
  if (origin) {
    return `${origin}${normalizedPath}`;
  }
  return `.${normalizedPath}`;
}

export function resolveCatalogImageUrl(imageUrl: string): string {
  if (!imageUrl) return imageUrl;
  if (/^(https?:|blob:|data:)/i.test(imageUrl)) return imageUrl;
  const origin = getCloudApiOrigin();
  if (origin) {
    const cleanPath = imageUrl.replace(/^\.\//, '/');
    return `${origin}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
  }
  return imageUrl;
}
