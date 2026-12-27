# Elevation data

`algeria-altitude.bin` is a crop (lon -9…12.5, lat 18.5…37.5) of `pvlib/data/Altitude.h5` from
[pvlib-python](https://github.com/pvlib/pvlib-python) 0.16.2 (BSD-3-Clause, © pvlib developers), produced by
`scripts/build_terrain.py`. pvlib derived that grid from the Mapzen / AWS Open Data **Terrain Tiles**.

Attribution for the underlying sources that cover this area:
- United States 3DEP and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
- Global ETOPO1 terrain data: U.S. National Oceanic and Atmospheric Administration.

Full list of Terrain Tiles sources: https://github.com/tilezen/joerd/blob/master/docs/data-sources.md

Resolution is 5 arc-minutes (about 9 km) with 28 m vertical steps. It is suitable for a national overview,
not for measuring the height of a place.
