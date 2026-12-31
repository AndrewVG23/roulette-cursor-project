// The other cars in Night Drive. Each was modelled in 3D and photographed at
// night from the angles this road's camera sees, so on the page a car is only a
// picture or two stamped down: nothing is modelled or lit while you drive.
// A car has two sheets. The first is the car with black paint and its lamps on.
// The second says how much paint colour each spot adds (red and blue) and how
// much of it is lamp (green), so one set of pictures does every colour.
(function (root) {
  'use strict';

  const VERSION = '20270111';
  const UNIT = 17.2;               // road units to a metre
  const TOUCH = !!root.matchMedia && root.matchMedia('(pointer: coarse)').matches;
  const MOST = TOUCH ? 9 : 11;     // cars kept ready, in colour
  const SHARP = TOUCH ? 0.8 : 1;
  const CARS = /*CARS*/{"bigsuv":{"wide":1.98,"long":4.98,"cells":[[6.2,0,904,2,325,277,162.1,266.2,135.48],[6.2,0.2,2,283,327,277,169.1,266.2,135.48],[6.2,0.42,2,2,404,278,248.4,267.2,135.48],[6.2,0.66,409,2,492,278,336.2,267.2,135.48],[6.2,0.95,332,283,601,277,442.7,266.2,135.48],[6.2,1.3,2,563,736,277,572.7,266.2,135.48],[9,0,741,563,227,186,113.4,180.4,93.33],[9,0.16,971,563,233,186,122.4,180.4,93.33],[9,0.33,2,843,280,186,171.3,180.4,93.33],[9,0.52,285,843,334,186,227.1,180.4,93.33],[9,0.73,622,843,396,186,288.9,180.4,93.33],[9,0.95,2,1032,462,186,353.8,180.4,93.33],[14,0,467,1032,147,116,73.4,114.3,60],[14,0.14,617,1032,157,116,84.9,114.3,60],[14,0.28,777,1032,185,116,114.8,114.3,60],[14,0.44,965,1032,218,116,149.1,114.3,60],[14,0.62,2,1221,257,116,187.7,114.3,60],[26,0,262,1221,99,77,49.2,76.2,40.38],[26,0.13,364,1221,112,77,63.7,76.2,40.38],[26,0.26,479,1221,132,77,84.7,76.2,40.38],[26,0.4,614,1221,154,77,107.3,76.2,40.38],[60,0,771,1221,43,34,21.2,33.4,17.5],[60,0.14,817,1221,49,34,30.7,33.4,17.5]]},"bus":{"wide":2.59,"long":12,"cells":[[6.2,0,2,2,405,427,202.4,416.3,135.48],[6.2,0.2,410,2,407,427,208.4,416.3,135.48],[6.2,0.42,820,2,501,427,303.6,416.3,135.48],[6.2,0.66,2,1292,633,426,435.5,415.3,135.48],[6.2,0.95,2,432,795,427,595.1,416.3,135.48],[6.2,1.3,2,862,993,427,787.9,416.3,135.48],[9,0,638,1292,282,295,140.9,289.3,93.33],[9,0.16,923,1292,283,295,144.9,289.3,93.33],[9,0.33,2,1721,356,295,219.2,289.3,93.33],[9,0.52,361,1721,445,295,309.4,289.3,93.33],[9,0.73,809,1721,546,295,410.2,289.3,93.33],[9,0.95,2,2019,652,295,514.8,289.3,93.33],[14,0,657,2019,183,191,91.7,189,60],[14,0.14,843,2019,193,191,103.8,189,60],[14,0.28,1039,2019,246,191,158.1,189,60],[14,0.44,2,2317,307,191,219.1,189,60],[14,0.62,312,2317,376,191,288.9,189,60],[26,0,691,2317,123,129,61.5,128.2,40.38],[26,0.13,817,2317,146,129,85.2,128.2,40.38],[26,0.26,966,2317,187,129,127.3,128.2,40.38],[26,0.4,1156,2317,232,129,173.8,128.2,40.38],[60,0,2,2511,53,57,26.5,56.9,17.5],[60,0.14,58,2511,71,57,45.4,56.9,17.5]]},"compact":{"wide":1.8,"long":4.45,"cells":[[6.2,0,696,240,302,234,150.9,223.1,135.48],[6.2,0.2,2,2,307,235,161.2,224.1,135.48],[6.2,0.42,1001,240,379,234,235.4,223.1,135.48],[6.2,0.66,2,478,461,234,317.6,223.1,135.48],[6.2,0.95,312,2,564,235,418.4,224.1,135.48],[6.2,1.3,2,240,691,235,540.3,224.1,135.48],[9,0,466,478,210,154,105,148.8,93.33],[9,0.16,679,478,218,154,116.4,148.8,93.33],[9,0.33,900,478,262,154,161.7,148.8,93.33],[9,0.52,2,715,311,154,212.5,148.8,93.33],[9,0.73,316,715,369,154,269.8,148.8,93.33],[9,0.95,688,715,430,154,330,148.8,93.33],[14,0,1121,715,136,95,68,92.4,60],[14,0.14,2,872,146,95,80,92.4,60],[14,0.28,151,872,172,95,107.4,92.4,60],[14,0.44,326,872,203,95,138.8,92.4,60],[14,0.62,532,872,238,95,174.2,92.4,60],[26,0,773,872,93,62,46.5,61.5,40.38],[26,0.13,869,872,104,62,59.4,61.5,40.38],[26,0.26,976,872,122,62,78.3,61.5,40.38],[26,0.4,1101,872,141,62,97.8,61.5,40.38],[60,0,1245,872,39,27,19.6,26.5,17.5],[60,0.14,1287,872,45,27,26.3,26.5,17.5]]},"ev":{"wide":1.92,"long":4.75,"cells":[[6.2,0,724,259,318,253,159,242.4,135.48],[6.2,0.2,1045,259,320,253,166,242.4,135.48],[6.2,0.42,2,516,396,253,244,242.4,135.48],[6.2,0.66,2,2,481,254,329.5,243.4,135.48],[6.2,0.95,486,2,587,254,433.1,243.4,135.48],[6.2,1.3,2,259,719,254,559.7,243.4,135.48],[9,0,401,516,221,169,110.6,163.5,93.33],[9,0.16,625,516,228,169,120.4,163.5,93.33],[9,0.33,856,516,273,169,167.7,163.5,93.33],[9,0.52,2,772,326,169,221.9,163.5,93.33],[9,0.73,331,772,385,169,280.8,163.5,93.33],[9,0.95,719,772,450,169,344.6,163.5,93.33],[14,0,1172,772,143,106,71.6,103.5,60],[14,0.14,2,944,154,106,84.2,103.5,60],[14,0.28,159,944,180,106,112,103.5,60],[14,0.44,342,944,213,106,145.1,103.5,60],[14,0.62,558,944,250,106,182.4,103.5,60],[26,0,811,944,97,69,48.9,68.3,40.38],[26,0.13,911,944,110,69,62.2,68.3,40.38],[26,0.26,1024,944,127,69,81.3,68.3,40.38],[26,0.4,1154,944,148,69,103,68.3,40.38],[60,0,1305,944,42,30,20.7,29.6,17.5],[60,0.14,1350,944,48,30,27.8,29.6,17.5]]},"exotic":{"wide":1.95,"long":4.5,"cells":[[6.2,0,2,2,321,214,160.1,202.6,135.48],[6.2,0.2,326,2,323,214,167.1,202.6,135.48],[6.2,0.42,652,2,397,214,242.8,202.6,135.48],[6.2,0.66,2,219,479,214,324.6,202.6,135.48],[6.2,0.95,484,219,582,214,426,202.6,135.48],[6.2,1.3,2,436,710,214,548.7,202.6,135.48],[9,0,715,436,224,138,112,132.5,93.33],[9,0.16,942,436,230,138,121.1,132.5,93.33],[9,0.33,2,653,274,138,166.7,132.5,93.33],[9,0.52,279,653,325,138,218.9,132.5,93.33],[9,0.73,607,653,382,138,275.7,132.5,93.33],[9,0.95,2,794,444,138,336.3,132.5,93.33],[14,0,449,794,145,84,72.5,81.4,60],[14,0.14,597,794,154,84,83.5,81.4,60],[14,0.28,754,794,180,84,111.1,81.4,60],[14,0.44,937,794,211,84,142.8,81.4,60],[14,0.62,1151,794,247,84,178.6,81.4,60],[26,0,2,935,99,53,49.5,52.5,40.38],[26,0.13,104,935,110,53,62.1,52.5,40.38],[26,0.26,217,935,127,53,80.2,52.5,40.38],[26,0.4,347,935,147,53,100.9,52.5,40.38],[60,0,497,935,42,23,20.9,22.2,17.5],[60,0.14,542,935,48,23,29.6,22.2,17.5]]},"gt":{"wide":1.87,"long":4.52,"cells":[[6.2,0,2,2,311,224,155.6,213.4,135.48],[6.2,0.2,316,2,315,224,163.9,213.4,135.48],[6.2,0.42,634,2,389,224,239.9,213.4,135.48],[6.2,0.66,2,229,470,224,321.9,213.4,135.48],[6.2,0.95,475,229,574,224,423.6,213.4,135.48],[6.2,1.3,2,456,702,224,546.5,213.4,135.48],[9,0,707,456,216,146,108.3,141,93.33],[9,0.16,926,456,224,146,118.7,141,93.33],[9,0.33,2,683,268,146,164.4,141,93.33],[9,0.52,273,683,319,146,216.8,141,93.33],[9,0.73,595,683,376,146,273.7,141,93.33],[9,0.95,2,832,439,146,335.5,141,93.33],[14,0,1079,832,140,89,70.1,86.6,60],[14,0.14,1222,832,150,89,81.7,86.6,60],[14,0.28,444,832,176,90,109.4,87.6,60],[14,0.44,623,832,207,90,141.2,87.6,60],[14,0.62,833,832,243,90,177.1,87.6,60],[26,0,2,981,94,58,46.9,57.1,40.38],[26,0.13,99,981,106,58,59.8,57.1,40.38],[26,0.26,208,981,125,58,80,57.1,40.38],[26,0.4,336,981,145,58,100.7,57.1,40.38],[60,0,484,981,41,25,20.2,24.4,17.5],[60,0.14,528,981,45,25,28,24.4,17.5]]},"muscle":{"wide":1.92,"long":4.8,"cells":[[6.2,0,2,2,318,234,159,223.3,135.48],[6.2,0.2,323,2,320,234,166,223.3,135.48],[6.2,0.42,646,2,397,234,244.5,223.3,135.48],[6.2,0.66,2,239,482,234,330.5,223.3,135.48],[6.2,0.95,487,239,589,234,434.8,223.3,135.48],[6.2,1.3,2,476,721,234,562,223.3,135.48],[9,0,726,476,221,153,110.6,148.1,93.33],[9,0.16,950,476,228,153,120.4,148.1,93.33],[9,0.33,2,713,274,153,168.1,148.1,93.33],[9,0.52,279,713,327,153,222.6,148.1,93.33],[9,0.73,609,713,387,153,282,148.1,93.33],[9,0.95,2,869,452,153,346.3,148.1,93.33],[14,0,457,869,143,94,71.6,91.8,60],[14,0.14,603,869,154,94,84.3,91.8,60],[14,0.28,760,869,181,94,112.3,91.8,60],[14,0.44,944,869,213,94,145.7,91.8,60],[14,0.62,2,1025,250,94,183.3,91.8,60],[26,0,255,1025,96,61,47.9,60.2,40.38],[26,0.13,354,1025,109,61,61.3,60.2,40.38],[26,0.26,466,1025,128,61,81.6,60.2,40.38],[26,0.4,597,1025,150,61,104.5,60.2,40.38],[60,0,750,1025,43,27,21.7,26.8,17.5],[60,0.14,796,1025,48,27,27.9,26.8,17.5]]},"pickup":{"wide":2.03,"long":5.88,"cells":[[6.2,0,2,2,331,292,165.5,281.4,135.48],[6.2,0.2,336,2,334,292,172.5,281.4,135.48],[6.2,0.42,673,2,418,292,258.5,281.4,135.48],[6.2,0.66,2,297,514,292,354.6,281.4,135.48],[6.2,0.95,519,297,633,292,471.2,281.4,135.48],[6.2,1.3,2,592,780,292,613.3,281.4,135.48],[9,0,785,592,231,196,115.7,190.9,93.33],[9,0.16,1019,592,237,196,124.3,190.9,93.33],[9,0.33,2,887,290,196,179.8,190.9,93.33],[9,0.52,295,887,351,196,240.8,190.9,93.33],[9,0.73,649,887,419,196,309.5,190.9,93.33],[9,0.95,2,1086,493,196,381.6,190.9,93.33],[14,0,498,1086,150,124,74.9,122.1,60],[14,0.14,651,1086,161,124,88.3,122.1,60],[14,0.28,815,1086,194,124,122.1,122.1,60],[14,0.44,1012,1086,232,124,160.9,122.1,60],[14,0.62,2,1285,275,124,204.6,122.1,60],[26,0,280,1285,101,82,50.2,81.3,40.38],[26,0.13,384,1285,116,82,66.5,81.3,40.38],[26,0.26,503,1285,139,82,90.7,81.3,40.38],[26,0.4,645,1285,164,82,116.8,81.3,40.38],[60,0,812,1285,45,36,22.6,35.7,17.5],[60,0.14,860,1285,53,36,31.7,35.7,17.5]]},"sedan":{"wide":1.84,"long":4.88,"cells":[[6.2,0,2,2,307,241,153.6,229.7,135.48],[6.2,0.2,312,2,312,241,162.8,229.7,135.48],[6.2,0.42,627,2,389,241,242.2,229.7,135.48],[6.2,0.66,2,246,475,241,329,229.7,135.48],[6.2,0.95,480,246,583,241,434.3,229.7,135.48],[6.2,1.3,2,490,716,241,562.8,229.7,135.48],[9,0,721,490,214,157,106.9,152.3,93.33],[9,0.16,938,490,222,157,118.1,152.3,93.33],[9,0.33,2,734,268,157,166.3,152.3,93.33],[9,0.52,273,734,322,157,221.4,152.3,93.33],[9,0.73,598,734,383,157,282.4,152.3,93.33],[9,0.95,2,894,448,157,346.4,152.3,93.33],[14,0,453,894,138,97,69.2,94.9,60],[14,0.14,594,894,149,97,81.7,94.9,60],[14,0.28,746,894,177,97,111.1,94.9,60],[14,0.44,926,894,210,97,144.8,94.9,60],[14,0.62,1139,894,248,97,182.9,94.9,60],[26,0,2,1054,94,63,47.3,62.4,40.38],[26,0.13,99,1054,107,63,61.1,62.4,40.38],[26,0.26,209,1054,125,63,80.7,62.4,40.38],[26,0.4,337,1054,146,63,102.9,62.4,40.38],[60,0,486,1054,40,27,20,26.8,17.5],[60,0.14,529,1054,47,27,27.4,26.8,17.5]]},"suv":{"wide":1.86,"long":4.6,"cells":[[6.2,0,898,2,310,265,155,254,135.48],[6.2,0.2,2,2,314,266,163.5,255,135.48],[6.2,0.42,2,271,388,265,240.3,254,135.48],[6.2,0.66,393,271,471,265,323.1,254,135.48],[6.2,0.95,319,2,576,266,425.9,255,135.48],[6.2,1.3,2,539,705,265,550.1,254,135.48],[9,0,710,539,215,177,107.8,172.1,93.33],[9,0.16,928,539,223,177,118.4,172.1,93.33],[9,0.33,2,807,268,177,164.7,172.1,93.33],[9,0.52,273,807,320,177,217.7,172.1,93.33],[9,0.73,596,807,377,177,275.4,172.1,93.33],[9,0.95,2,987,441,177,337.9,172.1,93.33],[14,0,446,987,140,111,69.8,108.9,60],[14,0.14,589,987,151,111,82.6,108.9,60],[14,0.28,743,987,176,111,109.7,108.9,60],[14,0.44,922,987,208,111,142,108.9,60],[14,0.62,1133,987,244,111,178.3,108.9,60],[26,0,2,1167,95,73,47.7,71.9,40.38],[26,0.13,100,1167,107,73,60.8,71.9,40.38],[26,0.26,210,1167,125,73,80.3,71.9,40.38],[26,0.4,338,1167,145,73,100.4,71.9,40.38],[60,0,486,1167,41,32,20.2,31.9,17.5],[60,0.14,530,1167,47,32,28.1,31.9,17.5]]},"taxi":{"wide":1.84,"long":4.88,"cells":[[6.2,0,2,2,307,256,153.6,244.7,135.48],[6.2,0.2,312,2,312,256,162.8,244.7,135.48],[6.2,0.42,627,2,389,256,242.2,244.7,135.48],[6.2,0.66,2,261,475,256,329,244.7,135.48],[6.2,0.95,480,261,583,256,434.3,244.7,135.48],[6.2,1.3,2,520,716,256,562.8,244.7,135.48],[9,0,721,520,214,170,106.9,165.3,93.33],[9,0.16,938,520,222,170,118.1,165.3,93.33],[9,0.33,2,779,268,170,166.3,165.3,93.33],[9,0.52,273,779,322,170,221.4,165.3,93.33],[9,0.73,598,779,383,170,282.4,165.3,93.33],[9,0.95,2,952,448,170,346.4,165.3,93.33],[14,0,453,952,138,106,69.2,103.9,60],[14,0.14,594,952,149,106,81.7,103.9,60],[14,0.28,746,952,177,106,111.1,103.9,60],[14,0.44,926,952,210,106,144.8,103.9,60],[14,0.62,1139,952,248,106,182.9,103.9,60],[26,0,2,1125,94,70,47.3,69.4,40.38],[26,0.13,99,1125,107,70,61.1,69.4,40.38],[26,0.26,209,1125,125,70,80.7,69.4,40.38],[26,0.4,337,1125,146,70,102.9,69.4,40.38],[60,0,486,1125,40,30,20,29.8,17.5],[60,0.14,529,1125,47,30,27.4,29.8,17.5]]},"van":{"wide":2.06,"long":5.55,"cells":[[6.2,0,2,2,335,351,167.5,339.5,135.48],[6.2,0.2,340,2,338,351,174.5,339.5,135.48],[6.2,0.42,681,2,418,351,256,339.5,135.48],[6.2,0.66,2,356,511,351,349.3,339.5,135.48],[6.2,0.95,516,356,627,351,463.3,339.5,135.48],[6.2,1.3,2,710,770,351,601.2,339.5,135.48],[9,0,775,710,234,240,117.1,234.9,93.33],[9,0.16,1012,710,239,240,125,234.9,93.33],[9,0.33,2,1064,291,240,178.5,234.9,93.33],[9,0.52,296,1064,349,240,237.4,234.9,93.33],[9,0.73,648,1064,415,240,303.7,234.9,93.33],[9,0.95,2,1307,486,240,373.2,234.9,93.33],[14,0,491,1307,152,154,75.8,152.2,60],[14,0.14,646,1307,162,154,88.5,152.2,60],[14,0.28,811,1307,193,154,120.9,152.2,60],[14,0.44,1007,1307,229,154,157.1,152.2,60],[14,0.62,2,1550,271,154,200,152.2,60],[26,0,276,1550,103,104,51.8,102.8,40.38],[26,0.13,382,1550,115,104,65.3,102.8,40.38],[26,0.26,500,1550,138,104,89.3,102.8,40.38],[26,0.4,641,1550,163,104,114.2,102.8,40.38],[60,0,807,1550,44,46,21.9,45.6,17.5],[60,0.14,854,1550,54,46,32.4,45.6,17.5]]}}/*END*/;

  const BODY = {
    'Ford F-150': 'pickup', 'Chevy Silverado': 'pickup', 'Ram 1500': 'pickup', 'Toyota Tacoma': 'pickup',
    'Toyota RAV4': 'suv', 'Honda CR-V': 'suv', 'Chevy Equinox': 'suv', 'Nissan Rogue': 'suv', 'Ford Escape': 'suv',
    'Hyundai Tucson': 'suv', 'Mazda CX-5': 'suv', 'VW Tiguan': 'suv', 'Subaru Outback': 'suv',
    'Ford Explorer': 'bigsuv', 'Jeep Grand Cherokee': 'bigsuv', 'Toyota Highlander': 'bigsuv', 'Honda Pilot': 'bigsuv', 'Kia Telluride': 'bigsuv',
    'Honda Civic': 'compact', 'Toyota Corolla': 'compact', 'Toyota Prius': 'compact',
    'Tesla Model Y': 'ev', 'Tesla Model S Plaid': 'ev',
    'Dodge Challenger Hellcat': 'muscle', 'Ford Mustang GT': 'muscle', 'BMW M4': 'muscle', 'Nissan GT-R': 'muscle',
    'Porsche 911': 'gt', 'Ferrari Roma': 'gt', 'Mercedes-AMG GT': 'gt',
    'Lamborghini Huracán': 'exotic', 'McLaren 720S': 'exotic', 'Corvette Stingray': 'exotic', 'Audi R8': 'exotic', 'Lamborghini Countach': 'exotic'
  };
  const KIND = { pickup: 'pickup', suv: 'suv', sedan: 'sedan', compact: 'compact', van: 'van', taxi: 'taxi', bus: 'bus', sports: 'muscle' };
  const bodyOf = (model, kind) => BODY[model] || KIND[kind] || 'sedan';

  // Real streets are mostly white, black, grey and silver
  const PAINTS = [['#e6e6e2', 26], ['#14161a', 23], ['#50565d', 19], ['#a3a8ac', 13], ['#1f3f6e', 9], ['#7d1a1c', 7], ['#2f4038', 3]];
  function paint(pick = Math.random()) {
    let r = pick * PAINTS.reduce((s, p) => s + p[1], 0);
    for (const [hex, n] of PAINTS) if ((r -= n) <= 0) return hex;
    return PAINTS[0][0];
  }

  const canvas = (w, h) => { const c = root.document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // Unpacking and colouring run on their own thread, so a drive never waits for
  // them. This function is that whole thread; nothing outside it can be used.
  function painter() {
    const linear = new Float32Array(256), screen = new Uint8ClampedArray(4096);
    for (let i = 0; i < 256; i++) { const v = i / 255; linear[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
    for (let i = 0; i < 4096; i++) { const v = i / 4095; screen[i] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); }
    const files = {};
    const file = (url) => files[url] || (files[url] = fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.blob(); }).catch((e) => { delete files[url]; throw e; }));
    async function pixels(url, k) {
      const im = await createImageBitmap(await file(url));
      const c = new OffscreenCanvas(Math.round(im.width * k), Math.round(im.height * k)), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0, c.width, c.height);
      im.close();
      return g.getImageData(0, 0, c.width, c.height);
    }
    const send = async (id, data) => { const im = await createImageBitmap(data); postMessage({ id, im }, [im]); };
    async function run({ id, car, map, hex, k }) {
      if (!k) { await Promise.all([file(car), file(map)]); return; } // just fetch it for later
      const [a, m] = await Promise.all([pixels(car, k), pixels(map, k)]);
      const p = a.data, q = m.data;
      if (hex) {
        const n = parseInt(hex.slice(1), 16), r = linear[n >> 16 & 255], g = linear[n >> 8 & 255], b = linear[n & 255];
        for (let i = 0; i < p.length; i += 4) {
          const red = linear[q[i]], blue = linear[q[i + 2]];
          if (!p[i + 3] || red + blue < 0.0004) continue;
          p[i] = screen[Math.min(4095, (linear[p[i]] + red * r) * 4095) | 0];
          p[i + 1] = screen[Math.min(4095, (linear[p[i + 1]] + (red + blue) / 2 * g) * 4095) | 0];
          p[i + 2] = screen[Math.min(4095, (linear[p[i + 2]] + blue * b) * 4095) | 0];
        }
      } else {
        // Night to lay over a car away from any light. Lamps show through it.
        for (let i = 0; i < p.length; i += 4) {
          p[i + 3] *= 1 - Math.min(1, q[i + 1] / 150);
          p[i] = 5; p[i + 1] = 6; p[i + 2] = 13;
        }
      }
      await send(id, a);
    }
    let line = Promise.resolve(); // one at a time
    onmessage = (e) => { line = line.then(() => run(e.data)).catch(() => postMessage({ id: e.data.id })); };
  }

  let thread = null, broken = false, count = 0;
  const waiting = new Map();
  function ask(job, done = () => {}) {
    if (broken) return done(null);
    if (!thread) {
      try {
        if (!root.OffscreenCanvas || !root.createImageBitmap) throw new Error('old browser');
        thread = new root.Worker(URL.createObjectURL(new Blob([`(${painter})()`], { type: 'text/javascript' })));
        thread.onmessage = (e) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); if (f) f(e.data.im || null); };
        thread.onerror = () => { broken = true; for (const f of waiting.values()) f(null); waiting.clear(); };
      } catch { broken = true; return done(null); }
    }
    const id = ++count, at = new URL(`assets/cars/${job.body}`, root.document.baseURI).href;
    if (done) waiting.set(id, done);
    thread.postMessage({ id, car: `${at}.webp?v=${VERSION}`, map: `${at}-map.webp?v=${VERSION}`, hex: job.hex, k: job.k });
  }

  // Finished pictures: a car in one colour, or the night for one kind of car
  const kept = new Map();
  function sheet(body, hex) {
    const key = body + (hex || '');
    let out = kept.get(key);
    if (out) {
      kept.delete(key); // most recently used goes last
      kept.set(key, out);
      return out;
    }
    out = { im: null, failed: false, since: 0, k: hex ? SHARP : 0.4 };
    kept.set(key, out);
    ask({ body, hex, k: out.k }, (im) => { out.im = im; out.failed = !im; });
    if (kept.size > MOST * 2) {
      for (const [old, s] of kept) {
        if (kept.size <= MOST * 2) break;
        if (s.im) { s.im.close(); kept.delete(old); }
      }
    }
    return out;
  }

  // Pictures nearest to this distance and angle, each with how solid to draw it
  const near = [];
  function choose(cells, dist, turn) {
    near.length = 0;
    const rows = cells.rows;
    let r = 0;
    while (r < rows.length - 1 && dist > rows[r + 1].d) r++;
    const a = rows[r], b = rows[r + 1];
    const f = b ? Math.max(0, Math.min(1, Math.log(dist / a.d) / Math.log(b.d / a.d))) : 0;
    const swap = Math.max(0, Math.min(1, (f - 0.38) / 0.24)); // change over quickly, midway
    const row = (of, k) => {
      const c = of.cells;
      let i = 0;
      while (i < c.length - 1 && turn > c[i + 1][1]) i++;
      const g = c[i + 1] ? Math.max(0, Math.min(1, (turn - c[i][1]) / (c[i + 1][1] - c[i][1]))) : 0;
      const t = Math.max(0, Math.min(1, (g - 0.3) / 0.4));
      if (t < 1) near.push([c[i], k]);
      if (t > 0) near.push([c[i + 1], t < 1 ? t * k : k]);
    };
    if (swap < 1) row(a, 1);
    if (swap > 0) row(b, swap);
    return near;
  }
  for (const body in CARS) {
    const rows = [];
    for (const c of CARS[body].cells) {
      let row = rows[rows.length - 1];
      if (!row || row.d !== c[0]) rows.push(row = { d: c[0], cells: [] });
      row.cells.push(c);
    }
    CARS[body].rows = rows;
  }

  // The haze of red round a lit lamp, painted once
  let glow = null;
  function halo() {
    if (glow) return glow;
    glow = canvas(64, 64);
    const g = glow.getContext('2d'), s = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [t, a] of [[0, 0.5], [0.18, 0.26], [0.45, 0.09], [1, 0]]) s.addColorStop(t, `rgba(255,58,40,${a})`);
    g.fillStyle = s;
    g.fillRect(0, 0, 64, 64);
    return glow;
  }
  // Where the lamps sit: out from the middle and up, in metres
  const LAMPS = { sedan: [0.76, 0.93], taxi: [0.76, 0.93], compact: [0.74, 0.92], suv: [0.76, 1.03], bigsuv: [0.83, 1.05], ev: [0.76, 1.01], pickup: [0.93, 1.03], van: [0.97, 1.21], bus: [1.07, 1.28], muscle: [0.68, 0.87], gt: [0.72, 0.78], exotic: [0.72, 0.73] };

  // o: body, color, x, y (middle of the back bumper on the road), scale (screen
  // to a road unit), deep (road units ahead of the camera), turn (sideways over
  // ahead, plus to the right), light 0..1, lean, tip, crush. False: not ready.
  function draw(ctx, o) {
    const coated = sheet(o.body, o.color), night = sheet(o.body);
    if (coated.failed || night.failed) return false;
    // Still on its way: leave a far one out, it fades in
    if (!coated.im || !night.im) return o.deep > 240;
    if (!coated.since) coated.since = performance.now();
    const base = ctx.globalAlpha * Math.min(1, (performance.now() - coated.since) / 350 + 0.05);
    const crush = o.crush || 0;
    const dim = Math.max(0, Math.min(0.8, (1 - o.light) * 0.95));
    ctx.save();
    ctx.translate(o.x, o.y);
    if (o.lean) ctx.rotate(o.lean);
    if (o.tip || crush) ctx.transform(1 + crush * 0.12, (o.tip || 0) * 0.12 + crush * 0.1, crush * 0.14, 1 - crush * 0.3, 0, 0);
    if (o.turn < 0) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = true;
    const { wide, long } = CARS[o.body], far = o.deep / UNIT, turn = Math.abs(o.turn);
    // How much of its side shows, seen from this far and this angle
    const side = (d, t) => long / (d + long) * (t * d - wide / 2);
    for (const [c, k] of choose(CARS[o.body], far, turn)) {
      const z = o.scale * UNIT / c[8], y = -c[7] * z, h = c[5] * z;
      // The side is stretched to fit, so neighbouring pictures line up as one
      // takes over from the other. The tail keeps its shape.
      const cut = Math.round(c[6] - wide / 2 * c[8]), was = side(c[0], c[1]), is = side(far, turn);
      const grow = cut > 4 && was > 0.25 && is > 0.1 ? Math.max(0.55, Math.min(1.8, is / was)) : 1;
      const edge = (cut - c[6]) * z;
      const stamp = ({ im, k: q }) => {
        if (grow === 1) return ctx.drawImage(im, c[2] * q, c[3] * q, c[4] * q, c[5] * q, -c[6] * z, y, c[4] * z, h);
        ctx.drawImage(im, c[2] * q, c[3] * q, cut * q, c[5] * q, edge - cut * z * grow, y, cut * z * grow, h);
        ctx.drawImage(im, (c[2] + cut) * q, c[3] * q, (c[4] - cut) * q, c[5] * q, edge, y, (c[4] - cut) * z, h);
      };
      ctx.globalAlpha = base * k;
      stamp(coated);
      if (dim > 0.02) {
        ctx.globalAlpha = base * k * dim;
        stamp(night);
      }
    }
    const [out, up] = LAMPS[o.body], z = o.scale * UNIT, h = halo();
    const lit = base * (crush > 0.4 ? 0.3 : 0.75);
    for (const side of [-1, 1]) {
      ctx.globalAlpha = lit;
      ctx.drawImage(h, (side * out - 0.5) * z, -(up + 0.42) * z, z, z * 0.84);
      ctx.globalAlpha = lit * 0.55; // and on the road below
      ctx.drawImage(h, (side * out - 0.6) * z, -0.15 * z, z * 1.2, z * 0.7);
    }
    ctx.restore();
    return true;
  }

  // A car has just turned up in the distance: get it ready now
  function expect(body, color) {
    if (!CARS[body]) return;
    sheet(body, color);
    sheet(body);
  }
  // Fetch the common ones early, so they are there the moment one turns up
  function load() {
    for (const body of ['pickup', 'suv', 'bigsuv', 'compact', 'sedan', 'ev']) ask({ body });
  }

  root.TrafficCars = { draw, expect, load, bodyOf, paint, CARS };
  const soon = () => setTimeout(load, 600);
  if (root.document.readyState === 'complete') soon();
  else root.addEventListener('load', soon, { once: true });
})(window);
