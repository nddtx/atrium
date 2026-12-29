/** Color math for the accent color. Users can pick any color, so text on and in it is adjusted. */

type Rgb = [number, number, number];

export function parseHex(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function toHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

/** Relative luminance as defined by WCAG 2. */
function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function mix(from: string, to: string, amount: number): string {
  const [a, b] = [parseHex(from), parseHex(to)];
  return toHex(a.map((channel, index) => channel + ((b[index] ?? 0) - channel) * amount) as Rgb);
}

/** Moves a color towards black or white until it is readable on all of the given backgrounds. */
export function readableOn(color: string, backgrounds: string[], target = 4.5): string {
  const isReadable = (candidate: string) =>
    backgrounds.every((background) => contrast(candidate, background) >= target);
  const goal = luminance(backgrounds[0] ?? '#ffffff') > 0.3 ? '#000000' : '#ffffff';
  for (let amount = 0; amount < 1; amount += 0.05) {
    const candidate = mix(color, goal, amount);
    if (isReadable(candidate)) return candidate;
  }
  return goal;
}

/** The better of white and near-black for text on a filled button. */
export function inkFor(background: string): string {
  return contrast('#ffffff', background) >= contrast('#0b1016', background) ? '#ffffff' : '#0b1016';
}
