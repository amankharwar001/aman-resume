# Portfolio

Next.js and Three.js. No backend, no environment variables.

    npm install
    npm run dev      # http://localhost:3000
    npm run build    # production check

| To change | Edit |
| --- | --- |
| Name, short bio, links, projects, other work, experience | `data/site.ts` |
| Text on the scroll journey | `data/stations.ts` |
| Labels in the 3D scene | `data/pins.ts` |
| Camera path, lens effects | `lib/world.ts` (`TRACK` and `STATIONS` at the top) |
| What Aman and the team do, and when | `lib/team.ts` |
| Loading and posing the people | `lib/people.ts`, files in `public/people` |
| Rooms and furniture | `lib/building.ts` |
| Outside of the building, terrace, roof garden, trees | `lib/exterior.ts` |
| Earth | `lib/earth.ts` |
| Drawing-to-building sequence | `lib/blueprint.ts` |
| Evening, night and rain | `lib/scene.ts`, `lib/rain.ts`, `lib/world.ts` |
| Search (Ctrl+K) entries | `components/Search.tsx` |
| Layers of a project ("Take it apart") | `views`, `routes` and `model` in `data/site.ts` |
| Colours, layout, CSS motion | `app/globals.css` |

Deploy: import the repository in Vercel, or run `npx vercel --prod`.

## Credits

Sky photo, surface textures, furniture, trees and shrubs: Poly Haven (CC0). Earth at night: NASA Black Marble (public domain). People and their movement: Microsoft Rocketbox (MIT, licence in `public/people/LICENSE.txt`).
