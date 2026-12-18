# Downtown Pacific Grove to Monarch Grove Sanctuary

In **Testing Gym → Menu → Destination**, choose [Downtown Pacific Grove](http://127.0.0.1:5191/?tab=gym&destination=downtown) or [Monarch Sanctuary](http://127.0.0.1:5191/?tab=gym&destination=sanctuary). The same locations have buttons in Map Study. The downtown stop is at Lighthouse and Forest. The western stop is on the walking path inside the sanctuary. Walk between districts or use the suit to inspect the terrain.

## Geography and interpretation

The December 18, 2026 snapshot joins the existing waterfront and Caledonia studies. The local origin is 36.6256° N, 121.91685° W. X points east and Z points south, in metres. Five adjoining patches retain 617 street and trail segments and 1,291 clipped building parts. A footprint crossing a patch edge may contribute several parts.

| Evidence | Use |
| --- | --- |
| [Lighthouse Avenue](https://www.openstreetmap.org/way/120393432) and [Ridge Road](https://www.openstreetmap.org/way/10473972) | Mapped street centerlines. Road widths and storefront treatments are estimates. |
| [Sanctuary boundary](https://www.openstreetmap.org/way/36809605) and [walking path](https://www.openstreetmap.org/way/863646920) | The polygon defines the grove. Trees stay clear of the mapped trail. |
| [Pacific Grove Museum of Natural History](https://www.pgmuseum.org/monarchs) | Ridge Road access, gravel walking path and nectar plants inform the scene. Monarchs are seasonal in nature. The game uses an illustrative group year-round. |
| [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) | Elevations sampled onto a 15 m grid. The last 30 m blend toward adjacent detailed districts. Movement samples the same triangular planes as the ground mesh. |

Closed building ways supply outlines. The extractor omits relation courtyards and minor access lanes. Heights use 3 m per tagged level or 5.6 m where unknown in the new district. Window bays, awnings, street trees, plant beds and resting quail are artistic placements. Streets are a local exploration prototype. The model does not determine accessibility or public rights of way.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived database in [pacific-grove-west.json](../src/data/pacific-grove-west.json) is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Terrain comes from USGS.

## Rebuild the cache

Use Python 3 with Pillow. Save the two OpenStreetMap XML responses as [south.osm](https://api.openstreetmap.org/api/0.6/map?bbox=-121.943,36.6155,-121.917,36.625) and [north.osm](https://api.openstreetmap.org/api/0.6/map?bbox=-121.939,36.623,-121.920,36.631), and the [USGS 32-bit float raster](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox=-121.9335,36.6173,-121.9182,36.6282&bboxSR=4326&imageSR=4326&size=110,78&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&adjustAspectRatio=false&f=image) as west.tif. Keep raw inputs outside the checkout. Supply the actual download date and review changes to the named ways before replacing the cache.

```sh
python3 scripts/extract-pacific-grove-west.py /tmp/south.osm /tmp/north.osm /tmp/west.tif \
  --downloaded 2026-12-18 --output src/data/pacific-grove-west.json
```

## Rendering and movement

- Each 150 m tile uses one draw and shares its vertex buffers between levels. Mid drops window details. Far drops awnings and minor structures. Projected building size drives switches while the full tile bounds drive culling. Roads, ground and collisions stay fixed.
- The Gym hides tiles beyond the fog. Near the trail, 26 poppies and three quail use two instance batches. At 70 m the small habitat and butterfly animation sleep. The shared tree batches have independent LOD.
- The walking controller bins fixed boxes into 48 m cells expanded by body radius. Moving hulls and gates retain live object references. Picking up or returning the rod rebuilds the lookup.
- Run `node --import tsx --test tests/pacific-grove.test.ts` for path clearance, spawn, terrain, collision and budget checks. With the preview running on port 5191, `node tests/grove-browser.mjs` checks both backends and writes daylight captures under `artifacts/grove/`.

## Review

The table counts triangles per color pass. Object rows are single specimens. The district row includes all new scenery before culling. Bytes cover geometry across all three levels, with shared tile vertex streams counted once.

| Subject | Near | Mid | Far | Draws | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| [California poppy](https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_esca2.pdf) | 450 | 306 | 72 | 1 | 89,424 |
| [California quail](https://www.allaboutbirds.org/guide/California_Quail/id) | 824 | 432 | 168 | 1 | 153,792 |

| Whole west extension | 109,391 | 82,571 | 61,476 | 65 | 6,828,632 |

Daylight samples from Chrome at 1280 × 800, auto LOD, include shadows and all active Gym content. WebGPU and WebGL 2 both reported 167 draws and 385,289 triangles downtown and 35 draws and 74,029 triangles in the sanctuary. The numbers depend on camera angle, weather and visible objects.

[Downtown](reviews/grove-downtown.jpg) · [Sanctuary](reviews/grove-sanctuary.jpg) · [Map Study](reviews/grove-map-sanctuary.jpg) · [Avatar close-up](reviews/grove-portrait.jpg)

## Water checks

The Gym, harbor and tank sample a moving caustic web. Two periodic flow channels occupy the existing texture’s green and blue channels. Two filtered samples vary the location and intensity of each light band without a per-frame upload. Run `node tests/tank-water-browser.mjs` to compare fixed-camera frames during playback, pause and reduced motion on WebGPU and WebGL 2.
