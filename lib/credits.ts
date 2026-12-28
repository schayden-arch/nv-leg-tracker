export type ImageCredit = {
  key: "tahoe" | "legislature" | "capitol" | "skyline" | "carson-valley";
  title: string;
  src: string;
  srcSmall: string;
  /** Left out when a photo was supplied without a credit. Then only its title shows. */
  author?: string;
  license?: string;
  licenseUrl?: string | null;
  source?: string;
  attributionRequired: boolean;
};

export const IMAGES: Record<ImageCredit["key"], ImageCredit> = {
  tahoe: {
    key: "tahoe",
    title: "Lake Tahoe, Nevada",
    src: "/images/tahoe-1600.webp",
    srcSmall: "/images/tahoe-800.webp",
    attributionRequired: false,
  },
  legislature: {
    key: "legislature",
    title: "Nevada Legislative Building, Carson City",
    src: "/images/legislature-1600.webp",
    srcSmall: "/images/legislature-800.webp",
    author: "Quintin Soloviev",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    source: "https://commons.wikimedia.org/wiki/File:Nevada_Legislature.jpg",
    attributionRequired: true,
  },
  capitol: {
    key: "capitol",
    title: "Nevada State Capitol, Carson City",
    src: "/images/capitol-1600.webp",
    srcSmall: "/images/capitol-800.webp",
    author: "Quintin Soloviev",
    license: "CC0 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    source: "https://commons.wikimedia.org/wiki/File:Nevada_State_Capitol_Building_-_Carson_City.jpg",
    attributionRequired: false,
  },
  skyline: {
    key: "skyline",
    title: "Aerial view of Carson City",
    src: "/images/skyline-1600.webp",
    srcSmall: "/images/skyline-800.webp",
    author: "Quintin Soloviev",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    source: "https://commons.wikimedia.org/wiki/File:Skyline_of_Carson_City,_NV.jpg",
    attributionRequired: true,
  },
  "carson-valley": {
    key: "carson-valley",
    title: "Carson Valley and the eastern Sierra Nevada",
    src: "/images/carson-valley-1600.webp",
    srcSmall: "/images/carson-valley-800.webp",
    author: "Michael R. Rosen, U.S. Geological Survey",
    license: "Public domain (U.S. federal government work)",
    licenseUrl: null,
    source: "https://commons.wikimedia.org/wiki/File:Carson_Valley,_Nevada.jpg",
    attributionRequired: false,
  },
};
