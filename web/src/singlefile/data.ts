// Product details from Singlefile Wines, verified 19 December 2026.
export type Wine = {
  name: string;
  vintage: string;
  priceLabel: string;
  bottleImage: string;
  productUrl: string;
  note: string;
};

export type Vineyard = {
  name: string;
  coordinates: [number, number];
  isApproximate: boolean;
  wines: Wine[];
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
          {
            name: "‘The Vivienne’ Chardonnay",
            vintage: "2023",
            priceLabel: "A$120",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2023_Vivienne_Bottleshot.png?v=1796711080",
            productUrl: "https://www.singlefilewines.com/products/2023-singlefile-the-vivienne-denmark-chardonnay",
            note: "Pithy citrus, stone fruit and sea spray minerality, with a silken texture balanced by mineral tension.",
          },
          {
            name: "Family Reserve Chardonnay",
            vintage: "2025",
            priceLabel: "A$68",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2025_Fam_Res_Chard_Bottleshot.png?v=1796711081",
            productUrl: "https://www.singlefilewines.com/products/2025-singlefile-family-reserve-denmark-chardonnay",
            note: "Grapefruit and nectarine with subtle French oak, balancing freshness and a gently creamy texture.",
          },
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
          {
            name: "Albany Fumé Blanc",
            vintage: "2026",
            priceLabel: "A$38",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2026_SV_Albany_Fume_Blanc_Bottleshot.png?v=1796711090",
            productUrl: "https://www.singlefilewines.com/products/2026-singlefile-single-vineyard-albany-fume-blanc",
            note: "Citrus and guava aromatics; pithy grapefruit and lemon with a silky, oak-derived texture.",
          },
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
          {
            name: "Single Vineyard Riesling",
            vintage: "2026",
            priceLabel: "A$39",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2026_SV_MB_Ries_Bottleshot.png?v=1796711088",
            productUrl: "https://www.singlefilewines.com/products/2026-singlefile-single-vineyard-mount-barker-riesling",
            note: "Bright lime and lemon with apple blossom; dry, elegant, with a gently saline minerality.",
          },
          {
            name: "Single Vineyard Pinot Noir",
            vintage: "2025",
            priceLabel: "A$42",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2025_SV_MB_Pinot_Noir_Bottleshot.png?v=1796711089",
            productUrl: "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-mount-barker-pinot-noir",
            note: "Lifted dark cherry and cranberry with soft dark florals and spice; medium bodied, bright acidity.",
          },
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
          {
            name: "Single Vineyard Pinot Noir",
            vintage: "2025",
            priceLabel: "A$42",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2025_SV_Por_Pinot_Noir_Bottleshot.png?v=1796711089",
            productUrl: "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-porongurup-pinot-noir",
            note: "Raspberry and delicate dark florals over earthy forest floor; soft texture, vibrant acidity.",
          },
        ],
      },
      {
        name: "Honan Vineyard",
        coordinates: [118.005, -34.67],
        isApproximate: true,
        wines: [
          {
            name: "‘The Pamela’ Riesling",
            vintage: "2026",
            priceLabel: "A$50",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2026_Pamela_Bottleshot.png?v=1796711088",
            productUrl: "https://www.singlefilewines.com/products/2026-singlefile-the-pamela-porongurup-riesling",
            note: "Vibrant citrus with pronounced river stone minerality and subtle hints of sea-spray.",
          },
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
          {
            name: "Grenache",
            vintage: "2025",
            priceLabel: "A$43",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2025_SV_FR_Grenache_Bottleshot.png?v=1796711089",
            productUrl: "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-frankland-river-grenache",
            note: "Perfumed cherry, cinnamon quill and wild herb; medium bodied, smooth and voluptuous.",
          },
          {
            name: "Clément V",
            vintage: "2025",
            priceLabel: "A$43",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2025_SV_FR_Clem_V_Bottleshot.png?v=1796711088",
            productUrl: "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-frankland-river-clement-v",
            note: "Mataro, grenache and shiraz blend: plum and dark berries, plush and juicy, medium bodied.",
          },
          {
            name: "Shiraz",
            vintage: "2025",
            priceLabel: "A$46",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2025_SV_FR_Shiraz_Bottleshot.png?v=1796711089",
            productUrl: "https://www.singlefilewines.com/products/2025-singlefile-single-vineyard-frankland-river-shiraz",
            note: "Cool-climate shiraz of currant, blackberry and white pepper, medium bodied with savoury complexity.",
          },
          {
            name: "Single Vineyard Cabernet Sauvignon",
            vintage: "2024",
            priceLabel: "A$46",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2024_SV_FR_Cab_Sauv_Bottleshot.png?v=1796711080",
            productUrl: "https://www.singlefilewines.com/products/2024-singlefile-single-vineyard-frankland-river-cabernet-sauvignon",
            note: "Inky mulberry and cassis, framed by pronounced dusty, savoury tannins and a long finish.",
          },
        ],
      },
      {
        name: "Riversdale Vineyard",
        coordinates: [117.08, -34.44],
        isApproximate: true,
        wines: [
          {
            name: "‘The Philip Adrian’ Cabernet Sauvignon",
            vintage: "2022",
            priceLabel: "A$120",
            bottleImage: "https://cdn.shopify.com/s/files/1/0683/9481/1492/files/2021_Philip_Adrien_Bottleshot.png?v=1796711079",
            productUrl: "https://www.singlefilewines.com/products/2022-singlefile-the-philip-adrian-frankland-river-cabernet-sauvignon",
            note: "From the Riversdale vineyard, planted in 1997 on deep gravel over clay; 100% cabernet sauvignon.",
          },
        ],
      },
    ],
  },
];

export const estate = regions[0].vineyards[0];
