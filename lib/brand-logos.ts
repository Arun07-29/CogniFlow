export interface BrandLogoMeta {
  src: string;
  alt: string;
  bgClass: string;
  imgClass?: string;
  imgPaddingClass?: string;
}

const BRAND_LOGO_BY_KEY: Record<string, BrandLogoMeta> = {
  "barsana-magic": {
    src: "/brands/barsana-magic.png",
    alt: "Barsana Magic logo",
    bgClass: "bg-[#0c482c]",
    imgClass: "object-contain",
  },
  barsana: {
    src: "/brands/barsana-magic.png",
    alt: "Barsana Magic logo",
    bgClass: "bg-[#0c482c]",
    imgClass: "object-contain",
  },
  "la-glamor": {
    src: "/brands/la-glamor.png",
    alt: "LA GLAMOR logo",
    bgClass: "bg-white",
    imgClass: "object-contain",
  },
  nukh: {
    src: "/brands/nukh.png",
    alt: "Nukh logo",
    bgClass: "bg-[#efe5d5]",
    imgClass: "object-cover",
  },
  rinks: {
    src: "/brands/rinks.jpg",
    alt: "Rinks logo",
    bgClass: "bg-[#38020c]",
    imgClass: "object-contain",
  },
  "rundown-creative": {
    src: "/brands/rundown-creative-community.jpg",
    alt: "Rundown Creative logo",
    bgClass: "bg-[#d8be98]",
    imgClass: "object-contain",
    imgPaddingClass: "p-4",
  },
  rundown: {
    src: "/brands/rundown-creative-community.jpg",
    alt: "Rundown logo",
    bgClass: "bg-[#d8be98]",
    imgClass: "object-contain",
    imgPaddingClass: "p-4",
  },
  "rundown-creative-agency": {
    src: "/brands/rundown-creative-community.jpg",
    alt: "Rundown Creative Agency logo",
    bgClass: "bg-[#d8be98]",
    imgClass: "object-cover scale-[1.08]",
  },
  "rundown-creative-community": {
    src: "/brands/rundown-creative-community.jpg",
    alt: "Rundown Creative Community logo",
    bgClass: "bg-[#d8be98]",
    imgClass: "object-contain",
    imgPaddingClass: "p-4",
  },
};

function normalizeBrandKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getBrandLogoMeta(
  slug?: string | null,
  name?: string | null
): BrandLogoMeta | null {
  const candidates = [slug, name].filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0
  );

  for (const candidate of candidates) {
    const key = normalizeBrandKey(candidate);
    if (BRAND_LOGO_BY_KEY[key]) {
      return BRAND_LOGO_BY_KEY[key];
    }
  }

  return null;
}
