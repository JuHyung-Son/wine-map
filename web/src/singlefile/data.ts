export type Vineyard = {
  name: string;
  coordinates: [number, number];
  isApproximate: boolean;
  wines: [name: string, url: string][];
};

export type Subregion = {
  name: string;
  story: string;
  summary: string;
  vineyards: Vineyard[];
};

export const overviewURL = "https://www.singlefilewines.com/pages/great-southern";
export const cellarURL = "https://www.singlefilewines.com/pages/cellar-door";

// Only the estate is geolocated. Other points are for exploring the GI, not directions.
export const regions: Subregion[] = [
  {
    name: "Denmark",
    story: "https://www.singlefilewines.com/pages/denmark",
    summary: "Cool-climate coastal subregion shaped by Southern Ocean maritime breezes; home to Singlefile's estate vineyard and Denmark Cellar Door.",
    vineyards: [
      {
        name: "Singlefile Vineyard",
        coordinates: [117.302386, -34.937485],
        isApproximate: false,
        wines: [
          ["2023 ‘The Vivienne’ Chardonnay", "https://www.singlefilewines.com/products/2023-singlefile-the-vivienne-denmark-chardonnay"],
          ["2025 Family Reserve Chardonnay", "https://www.singlefilewines.com/products/2025-singlefile-family-reserve-denmark-chardonnay"],
        ],
      },
    ],
  },
  {
    name: "Albany",
    story: "https://www.singlefilewines.com/pages/albany",
    summary: "Maritime subregion cradled by the Southern Ocean, where cool coastal winds preserve vibrant aromatics and crisp natural acidity.",
    vineyards: [
      {
        name: "Chester Pass Vineyard",
        coordinates: [117.84, -34.92],
        isApproximate: true,
        wines: [
          ["2026 Albany Fumé Blanc", "https://www.singlefilewines.com/products/2026-singlefile-single-vineyard-albany-fume-blanc"],
        ],
      },
    ],
  },
  {
    name: "Mount Barker",
    story: "https://www.singlefilewines.com/pages/mount-barker",
    summary: "Birthplace of the Great Southern wine region, defined by ancient gravelly soils, elevation, and cool nights ideal for Riesling and Pinot Noir.",
    vineyards: [
      {
        name: "Moore River Vineyard",
        coordinates: [117.54, -34.65],
        isApproximate: true,
        wines: [
          ["2026 Single Vineyard Riesling", "https://www.singlefilewines.com/products/2026-singlefile-single-vineyard-mount-barker-riesling"],
          ["2025 Single Vineyard Pinot Noir", "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-mount-barker-pinot-noir"],
        ],
      },
    ],
  },
  {
    name: "Porongurup",
    story: "https://www.singlefilewines.com/pages/porongurup",
    summary: "Ancient granite range with high-elevation slopes and cool airflow, celebrated for finely structured Riesling and aromatic Pinot Noir.",
    vineyards: [
      {
        name: "Quin Vineyard",
        coordinates: [117.86, -34.65],
        isApproximate: true,
        wines: [
          ["2025 Single Vineyard Pinot Noir", "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-porongurup-pinot-noir"],
        ],
      },
      {
        name: "Honan Vineyard",
        coordinates: [118.005, -34.67],
        isApproximate: true,
        wines: [
          ["2026 ‘The Pamela’ Riesling", "https://www.singlefilewines.com/products/2026-singlefile-the-pamela-porongurup-riesling"],
        ],
      },
    ],
  },
  {
    name: "Frankland River",
    story: "https://www.singlefilewines.com/pages/frankland-river",
    summary: "Warm inland subregion of rolling valleys and gravelly loam soils with rich viticultural heritage for structured reds.",
    vineyards: [
      {
        name: "Donnelly River Vineyard",
        coordinates: [116.93, -34.27],
        isApproximate: true,
        wines: [
          ["2025 Grenache", "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-frankland-river-grenache"],
          ["Clément V", "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-frankland-river-clement-v"],
          ["Shiraz", "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-frankland-river-shiraz"],
          ["2024 Single Vineyard Cabernet Sauvignon", "https://www.singlefilewines.com/products/2024-singlefile-single-vineyard-frankland-river-cabernet-sauvignon"],
        ],
      },
      {
        name: "Riversdale Vineyard",
        coordinates: [117.08, -34.44],
        isApproximate: true,
        wines: [
          ["2022 ‘The Philip Adrian’ Cabernet Sauvignon", "https://www.singlefilewines.com/products/2022-singlefile-the-philip-adrian-frankland-river-cabernet-sauvignon"],
        ],
      },
    ],
  },
];

export const estate = regions[0].vineyards[0];
