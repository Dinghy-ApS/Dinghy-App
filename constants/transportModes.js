// constants/transportModes.js
// Centrale transport-flow konstanter for Dinghy.
// Alle 4 flows: pickup, onsite, dropoff, sailing.

export const TRANSPORT_MODES = {
  PICKUP:  'pickup',   // Mekanikeren henter båden
  ONSITE:  'onsite',   // Mekanikeren kommer ud til stedet
  DROPOFF: 'dropoff',  // Bådejeren afleverer
  SAILING: 'sailing',  // Bådejeren sejler
};

export const TRANSPORT_MODE_LABELS = {
  pickup:  'Mekanikeren henter båden',
  onsite:  'Mekanikeren kommer ud til båden',
  dropoff: 'Jeg afleverer båden',
  sailing: 'Jeg sejler båden derhen',
};

export const TRANSPORT_MODE_BADGE_LABELS = {
  pickup:  'Mekaniker henter båden',
  onsite:  'Mekaniker kommer til båden',
  dropoff: 'Bådejer afleverer båden',
  sailing: 'Bådejer sejler båden',
};

export const TRANSPORT_MODE_PUBLIC_LABELS = {
  pickup:  'Mekanikeren henter båden',
  onsite:  'Mekanikeren kommer til båden',
  dropoff: 'Bådejeren afleverer båden hos mekanikeren',
  sailing: 'Bådejeren sejler båden til mekanikeren',
};

export const TRANSPORT_MODE_DESCRIPTIONS = {
  pickup:  'Mekanikeren kører ud og henter din båd',
  onsite:  'Mekanikeren møder op og arbejder på din bådplads',
  dropoff: 'Du kører båden til mekanikeren',
  sailing: 'Du sejler båden til mekanikeren — kræver ophejsning',
};

export const TRANSPORT_MODE_ICONS = {
  pickup:  'car-outline',
  onsite:  'construct-outline',
  dropoff: 'boat-outline',
  sailing: 'navigate-outline',
};

// Bådejeren transporterer selv — ingen adresse vises, transportomkostning = 0
export const ownerTransports = (mode) =>
  mode === 'dropoff' || mode === 'sailing';

// Mekanikeren transporterer — adresse vises, transportomkostning beregnes
export const mechanicTransports = (mode) =>
  mode === 'pickup' || mode === 'onsite';

// Normalisér: håndterer både nye værdier og gamle (mechanic_comes / owner_delivers)
export function normalizeTransportMode(v) {
  const s = String(v || '').trim().toLowerCase();
  if (s === 'pickup' || s === 'onsite' || s === 'dropoff' || s === 'sailing') return s;
  // Backward-compat for data gemt med de gamle streng-værdier
  if (s === 'owner_delivers') return 'dropoff';
  if (s === 'mechanic_comes') return 'pickup';
  return 'pickup';
}

function formatDistanceSuffix(mode, ownerDeliveryDistanceKm) {
  const km = Number(ownerDeliveryDistanceKm);
  if (!ownerTransports(mode) || !Number.isFinite(km) || km <= 0) return '';
  return ` · max ${Math.round(km)} km`;
}

export function getTransportModeBadgeLabel(value) {
  const mode = normalizeTransportMode(value);
  return TRANSPORT_MODE_BADGE_LABELS[mode] ?? TRANSPORT_MODE_BADGE_LABELS.pickup;
}

export function getTransportModeDisplayLabel(value, { ownerDeliveryDistanceKm = null } = {}) {
  const mode = normalizeTransportMode(value);
  const base = TRANSPORT_MODE_PUBLIC_LABELS[mode] ?? TRANSPORT_MODE_PUBLIC_LABELS.pickup;
  return `${base}${formatDistanceSuffix(mode, ownerDeliveryDistanceKm)}`;
}

export function getTransportModeHint(value, { ownerDeliveryDistanceKm = null } = {}) {
  const mode = normalizeTransportMode(value);
  const base =
    mode === 'pickup'
      ? 'Mekanikeren henter båden ved dens lokation.'
      : mode === 'onsite'
        ? 'Mekanikeren udfører arbejdet ved bådens lokation.'
        : mode === 'dropoff'
          ? 'Bådejeren afleverer båden hos mekanikeren.'
          : 'Bådejeren sejler båden til mekanikeren.';

  const km = Number(ownerDeliveryDistanceKm);
  if (!ownerTransports(mode) || !Number.isFinite(km) || km <= 0) return base;
  return `${base} Maks ${Math.round(km)} km.`;
}

export function getTransportModeIcon(value) {
  const mode = normalizeTransportMode(value);
  return TRANSPORT_MODE_ICONS[mode] ?? TRANSPORT_MODE_ICONS.pickup;
}
