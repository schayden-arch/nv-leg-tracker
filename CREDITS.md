# Credits

## Header photographs

`tahoe-1600.webp` and `tahoe-800.webp` (Lake Tahoe, Nevada) are on the dashboard and the home screen. The owner supplied the photo. Its photographer and license are not recorded yet. Add them here and in `lib/credits.ts` if a credit is needed.

Every other file in `public/images/` is a resized WebP copy of the original on Wikimedia Commons. Only size and format were changed. The UI shows the credit line on every banner that uses one of these, with links to the source and the license.

| File | Subject | Author | License | Source |
| --- | --- | --- | --- | --- |
| `legislature-1600.webp`, `legislature-800.webp` | Nevada Legislative Building, Carson City (March 28, 2025) | Quintin Soloviev | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [File:Nevada_Legislature.jpg](https://commons.wikimedia.org/wiki/File:Nevada_Legislature.jpg) |
| `capitol-1600.webp`, `capitol-800.webp` | Nevada State Capitol, Carson City (March 28, 2025) | Quintin Soloviev | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [File:Nevada_State_Capitol_Building_-_Carson_City.jpg](https://commons.wikimedia.org/wiki/File:Nevada_State_Capitol_Building_-_Carson_City.jpg) |
| `skyline-1600.webp`, `skyline-800.webp` | Aerial view of Carson City (March 28, 2025) | Quintin Soloviev | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [File:Skyline_of_Carson_City,_NV.jpg](https://commons.wikimedia.org/wiki/File:Skyline_of_Carson_City,_NV.jpg) |
| `carson-valley-1600.webp`, `carson-valley-800.webp` | Carson Valley with the eastern Sierra Nevada (January 2009) | Michael R. Rosen, U.S. Geological Survey | Public domain, work of the U.S. federal government | [File:Carson_Valley,_Nevada.jpg](https://commons.wikimedia.org/wiki/File:Carson_Valley,_Nevada.jpg) |

CC BY 4.0 requires the author's name, a link to the license, and a note that the image was changed. The banner credit gives all three ("resized"). CC0 and public domain need no credit, and the app gives one anyway.

## Legislator headshots

Member photos are the official portraits the Nevada Legislature posts on each member's page at `www.leg.state.nv.us/App/Legislator/A/...` for the 84th Session (2027). The exact image URL for each member is stored in `legislators.photo_source_url`, and the snapshot used at build time is in `data/legislator-photos.json`. The app fetches each photo once through `/api/photos/<id>`, keeps a resized copy in the `legislator_photos` table, and refreshes it after 30 days. Members with no posted portrait show their initials.

Photos are credited in the UI as "Photo: Nevada Legislature". They are used here to identify members in a private tracker for one user.

## Outlet logos and labels

Logos in the news feed are each outlet's own site icon and belong to the outlet. The common ones are in `public/outlets`, saved December 28, 2026. The server fetches any other outlet's icon once and keeps a small copy. They are used only to show who published a story in a private tracker for one user.

Lean labels are copied from Media Bias/Fact Check and AllSides. The list, with the rater for each outlet, is in `lib/news/outlets.ts`.

## Fonts and libraries

- Geist Sans and Geist Mono, by Vercel, SIL Open Font License 1.1, bundled through the `geist` npm package.
- Icons from Lucide, ISC License.
- Charts by Recharts, MIT License. Motion by Framer Motion, MIT License. Command menu by cmdk, MIT License.
