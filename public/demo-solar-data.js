import { createDefaultQuotationConfigurations, defaultMaterialPricingBasis } from './quotation-config.js';
import { referenceSolarKitMaterials } from './solar-kits.js';

const DEMO_GST_RATE = 8.9;

const SOLAR_CASES = [
  {
    id: 'ONGRID-3KW',
    systemType: 'On-grid',
    panelClassification: 'NDCR',
    panelWattageWp: 640,
    nominalCapacityKw: 3,
    actualSolarCapacityKw: 3.2,
    panelQuantity: 5,
    inverterCapacityKw: 3,
    phase: 'Single Phase',
    prices: [76802, 108791, 127793, 141082, 145914],
    source: 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1',
    row: '3.2 kW, 5 × 640 Wp, 3 kW single-phase inverter'
  },
  {
    id: 'ONGRID-5KW',
    systemType: 'On-grid',
    panelClassification: 'NDCR',
    panelWattageWp: 640,
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 5.12,
    panelQuantity: 8,
    inverterCapacityKw: 5,
    phase: 'Single Phase',
    prices: [113067, 150794, 179788, 201050, 208781],
    source: 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 7',
    row: '5.12 kW, 8 × 640 Wp, 5 kW single-phase inverter'
  },
  {
    id: 'ONGRID-10KW',
    systemType: 'On-grid',
    panelClassification: 'NDCR',
    panelWattageWp: 640,
    nominalCapacityKw: 10,
    actualSolarCapacityKw: 10.24,
    panelQuantity: 16,
    inverterCapacityKw: 10,
    phase: 'Three Phase',
    prices: [227782, 286480, 342594, 379969, 391295],
    source: 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 2, row 11',
    row: '10.24 kW, 16 × 640 Wp, 10 kW three-phase inverter'
  },
  {
    id: 'OFFGRID-3KW',
    systemType: 'Off-grid',
    sourceSystemType: 'Hybrid',
    panelClassification: 'NDCR',
    panelWattageWp: 640,
    nominalCapacityKw: 3,
    actualSolarCapacityKw: 3.2,
    panelQuantity: 5,
    inverterCapacityKw: 3,
    phase: 'Single Phase',
    batteryVoltage: 51,
    batteryCapacityAh: 100,
    batteryQuantity: 1,
    prices: [212042, 248426, 267755, 283057, 285876],
    source: 'CP HYB PRICE LIST - N-DCR-640.pdf, page 1',
    row: '3.2 kW, 5 × 640 Wp, 3 kW single-phase hybrid inverter, 51 V 100 Ah × 1 battery'
  },
  {
    id: 'OFFGRID-5KW',
    systemType: 'Off-grid',
    sourceSystemType: 'Hybrid',
    panelClassification: 'NDCR',
    panelWattageWp: 640,
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 5.12,
    panelQuantity: 8,
    inverterCapacityKw: 5,
    phase: 'Single Phase',
    batteryVoltage: 51,
    batteryCapacityAh: 100,
    batteryQuantity: 1,
    prices: [256735, 291395, 321678, 342940, 349383],
    source: 'CP HYB PRICE LIST - N-DCR-640.pdf, page 1, row 2',
    row: '5.12 kW, 8 × 640 Wp, 5 kW single-phase hybrid inverter, 51 V 100 Ah × 1 battery'
  },
  {
    id: 'OFFGRID-10KW',
    systemType: 'Off-grid',
    sourceSystemType: 'Hybrid',
    panelClassification: 'NDCR',
    panelWattageWp: 640,
    nominalCapacityKw: 10,
    actualSolarCapacityKw: 10.24,
    panelQuantity: 16,
    inverterCapacityKw: 10,
    phase: 'Three Phase',
    batteryVoltage: 51,
    batteryCapacityAh: 100,
    batteryQuantity: 1,
    prices: [436024, 494634, 548514, 590373, 603058],
    source: 'CP HYB PRICE LIST - N-DCR-640.pdf, page 1, row 5',
    row: '10.24 kW, 16 × 640 Wp, 10 kW three-phase hybrid inverter, 51 V 100 Ah × 1 battery'
  },
  {
    id: 'ONGRID-DCR-3KW',
    systemType: 'On-grid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 3,
    actualSolarCapacityKw: 3,
    panelQuantity: 5,
    inverterCapacityKw: 3,
    phase: 'Single Phase',
    prices: [107862, 140731, 157720, 170178, 174708],
    source: 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 2',
    row: '3.0 kW, 5 × 600 Wp, 3 kW single-phase inverter'
  },
  {
    id: 'ONGRID-DCR-4-8KW-1PH',
    systemType: 'On-grid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 4.8,
    panelQuantity: 8,
    inverterCapacityKw: 5,
    phase: 'Single Phase',
    prices: [162763, 196261, 223443, 243376, 251027],
    source: 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 5',
    row: '4.8 kW, 8 × 600 Wp, 5 kW single-phase inverter'
  },
  {
    id: 'ONGRID-DCR-4-8KW-3PH',
    systemType: 'On-grid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 4.8,
    panelQuantity: 8,
    inverterCapacityKw: 5,
    phase: 'Three Phase',
    prices: [186535, 230912, 256521, 276794, 286458],
    source: 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 6',
    row: '4.8 kW, 8 × 600 Wp, 5 kW three-phase inverter'
  },
  {
    id: 'ONGRID-DCR-5-4KW-1PH',
    systemType: 'On-grid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 5.4,
    panelQuantity: 9,
    inverterCapacityKw: 5,
    phase: 'Single Phase',
    prices: [185671, 224157, 251137, 279300, 288134],
    source: 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 7',
    row: '5.4 kW, 9 × 600 Wp, 5 kW single-phase inverter'
  },
  {
    id: 'ONGRID-DCR-5-4KW-3PH',
    systemType: 'On-grid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 5.4,
    panelQuantity: 9,
    inverterCapacityKw: 5,
    phase: 'Three Phase',
    prices: [203054, 248206, 278785, 304607, 311403],
    source: 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 8',
    row: '5.4 kW, 9 × 600 Wp, 5 kW three-phase inverter'
  },
  {
    id: 'ONGRID-DCR-9KW',
    systemType: 'On-grid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 9,
    actualSolarCapacityKw: 9,
    panelQuantity: 15,
    inverterCapacityKw: 8,
    phase: 'Three Phase',
    prices: [310527, 369225, 420191, 457565, 468891],
    source: 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 3, row 12',
    row: '9.0 kW, 15 × 600 Wp, 8 kW three-phase inverter; highest on-grid DCR row'
  },
  {
    id: 'OFFGRID-DCR-3KW',
    systemType: 'Off-grid',
    sourceSystemType: 'Hybrid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 3,
    actualSolarCapacityKw: 3,
    panelQuantity: 5,
    inverterCapacityKw: 3,
    phase: 'Single Phase',
    batteryVoltage: 51,
    batteryCapacityAh: 100,
    batteryQuantity: 1,
    prices: [243101, 279485, 297606, 310064, 314595],
    source: 'CP HYB PRICE LIST - DCR-600.pdf, page 1, row 1',
    row: '3.0 kW, 5 × 600 Wp, 3 kW single-phase hybrid inverter, 51 V 100 Ah × 1 battery'
  },
  {
    id: 'OFFGRID-DCR-5-4KW-1PH',
    systemType: 'Off-grid',
    sourceSystemType: 'Hybrid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 5.4,
    panelQuantity: 9,
    inverterCapacityKw: 5,
    phase: 'Single Phase',
    batteryVoltage: 51,
    batteryCapacityAh: 100,
    batteryQuantity: 1,
    prices: [306431, 341091, 369480, 389413, 395454],
    source: 'CP HYB PRICE LIST - DCR-600.pdf, page 1, row 2',
    row: '5.4 kW, 9 × 600 Wp, 5 kW single-phase hybrid inverter, 51 V 100 Ah × 1 battery'
  },
  {
    id: 'OFFGRID-DCR-5-4KW-3PH',
    systemType: 'Off-grid',
    sourceSystemType: 'Hybrid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 5.4,
    panelQuantity: 9,
    inverterCapacityKw: 5,
    phase: 'Three Phase',
    batteryVoltage: 51,
    batteryCapacityAh: 100,
    batteryQuantity: 1,
    prices: [378020, 423671, 449040, 468973, 475014],
    source: 'CP HYB PRICE LIST - DCR-600.pdf, page 1, row 3',
    row: '5.4 kW, 9 × 600 Wp, 5 kW three-phase hybrid inverter, 51 V 100 Ah × 1 battery'
  },
  {
    id: 'OFFGRID-DCR-10KW',
    systemType: 'Off-grid',
    sourceSystemType: 'Hybrid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 10,
    actualSolarCapacityKw: 10.2,
    panelQuantity: 17,
    inverterCapacityKw: 10,
    phase: 'Three Phase',
    batteryVoltage: 51,
    batteryCapacityAh: 100,
    batteryQuantity: 1,
    prices: [552060, 610670, 664580, 706938, 719773],
    source: 'CP HYB PRICE LIST - DCR-600.pdf, page 1, row 5',
    row: '10.2 kW, 17 × 600 Wp, 10 kW three-phase hybrid inverter, 51 V 100 Ah × 1 battery'
  },
  {
    id: 'OFFGRID-DCR-15KW',
    systemType: 'Off-grid',
    sourceSystemType: 'Hybrid',
    panelClassification: 'DCR',
    panelWattageWp: 600,
    nominalCapacityKw: 15,
    actualSolarCapacityKw: 15,
    panelQuantity: 25,
    inverterCapacityKw: 15,
    phase: 'Three Phase',
    batteryVoltage: 51,
    batteryCapacityAh: 100,
    batteryQuantity: 2,
    prices: [807058, 877484, 956763, 1019054, 1037930],
    source: 'CP HYB PRICE LIST - DCR-600.pdf, page 1, row 6',
    row: '15.0 kW, 25 × 600 Wp, 15 kW three-phase hybrid inverter, 51 V 100 Ah × 2 batteries'
  }
];

const ADDITIONAL_SOLAR_CASES = [
  ['OFFGRID-5-12KW-3PH', 'Off-grid', 'Hybrid', 'NDCR', 640, 5, 5.12, 8, 5, 'Three Phase', 1, [328325, 373976, 401036, 422298, 428741], 'CP HYB PRICE LIST - N-DCR-640.pdf, page 1, row 3', '5.12 kW, 8 × 640 Wp, 5 kW three-phase hybrid inverter, 51 V 100 Ah × 1 battery'],
  ['OFFGRID-8-32KW', 'Off-grid', 'Hybrid', 'NDCR', 640, 8, 8.32, 13, 8, 'Three Phase', 1, [395344, 451885, 496598, 526105, 535619], 'CP HYB PRICE LIST - N-DCR-640.pdf, page 1, row 4', '8.32 kW, 13 × 640 Wp, 8 kW three-phase hybrid inverter, 51 V 100 Ah × 1 battery'],
  ['OFFGRID-15-36KW', 'Off-grid', 'Hybrid', 'NDCR', 640, 15, 15.36, 24, 15, 'Three Phase', 2, [641326, 711753, 795537, 854682, 873558], 'CP HYB PRICE LIST - N-DCR-640.pdf, page 1, row 6', '15.36 kW, 24 × 640 Wp, 15 kW three-phase hybrid inverter, 51 V 100 Ah × 2 batteries'],
  ['OFFGRID-DCR-8-4KW', 'Off-grid', 'Hybrid', 'DCR', 600, 8, 8.4, 14, 8, 'Three Phase', 1, [492744, 549285, 592413, 623807, 633321], 'CP HYB PRICE LIST - DCR-600.pdf, page 1, row 4', '8.4 kW, 14 × 600 Wp, 8 kW three-phase hybrid inverter, 51 V 100 Ah × 1 battery'],
  ['ONGRID-DCR-2-4KW', 'On-grid', 'On-grid', 'DCR', 600, 2, 2.4, 4, 2, 'Single Phase', 0, [88471, 122977, 138958, 148925, 152549], 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 1', '2.4 kW, 4 × 600 Wp, 2 kW single-phase inverter'],
  ['ONGRID-DCR-4-2KW-1PH', 'On-grid', 'On-grid', 'DCR', 600, 4, 4.2, 7, 4, 'Single Phase', 0, [146117, 179616, 203400, 220841, 227385], 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 3', '4.2 kW, 7 × 600 Wp, 4 kW single-phase inverter'],
  ['ONGRID-DCR-4-2KW-3PH', 'On-grid', 'On-grid', 'DCR', 600, 4, 4.2, 7, 4, 'Three Phase', 0, [166572, 213403, 235916, 252565, 259700], 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 4', '4.2 kW, 7 × 600 Wp, 4 kW three-phase inverter'],
  ['ONGRID-DCR-6KW', 'On-grid', 'On-grid', 'DCR', 600, 6, 6, 10, 6, 'Three Phase', 0, [224270, 272039, 306015, 329548, 337224], 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 1, row 9', '6.0 kW, 10 × 600 Wp, 6 kW three-phase inverter'],
  ['ONGRID-DCR-7-2KW', 'On-grid', 'On-grid', 'DCR', 600, 8, 7.2, 12, 8, 'Three Phase', 0, [258361, 307036, 356884, 384644, 395844], 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 2, row 10', '7.2 kW, 12 × 600 Wp, 8 kW three-phase inverter'],
  ['ONGRID-DCR-8-4KW', 'On-grid', 'On-grid', 'DCR', 600, 8, 8.4, 14, 8, 'Three Phase', 0, [293882, 349636, 398889, 433546, 444116], 'CP ONGRID PRICE LIST - SUBSIDY -600WP.pdf, page 2, row 11', '8.4 kW, 14 × 600 Wp, 8 kW three-phase inverter'],
  ['ONGRID-2-56KW', 'On-grid', 'On-grid', 'NDCR', 640, 2, 2.56, 4, 2, 'Single Phase', 0, [63624, 99010, 115117, 125748, 129614], 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 1', '2.56 kW, 4 × 640 Wp, 2 kW single-phase inverter'],
  ['ONGRID-4-48KW-1PH', 'On-grid', 'On-grid', 'NDCR', 640, 4, 4.48, 7, 4, 'Single Phase', 0, [102634, 136133, 161502, 180106, 187073], 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 3', '4.48 kW, 7 × 640 Wp, 4 kW single-phase inverter'],
  ['ONGRID-4-48KW-3PH', 'On-grid', 'On-grid', 'NDCR', 640, 4, 4.48, 7, 4, 'Three Phase', 0, [125605, 170977, 196435, 212623, 221804], 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 5', '4.48 kW, 7 × 640 Wp, 4 kW three-phase inverter'],
  ['ONGRID-5-12KW-3PH', 'On-grid', 'On-grid', 'NDCR', 640, 5, 5.12, 8, 5, 'Three Phase', 0, [147147, 192298, 224916, 252460, 259708], 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 7', '5.12 kW, 8 × 640 Wp, 5 kW three-phase inverter'],
  ['ONGRID-6-4KW', 'On-grid', 'On-grid', 'NDCR', 640, 6, 6.4, 10, 6, 'Three Phase', 0, [162151, 209919, 246161, 256254, 279534], 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 8', '6.4 kW, 10 × 640 Wp, 6 kW three-phase inverter'],
  ['ONGRID-7-68KW', 'On-grid', 'On-grid', 'NDCR', 640, 8, 7.68, 12, 8, 'Three Phase', 0, [183818, 234380, 285059, 316952, 326616], 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 9', '7.68 kW, 12 × 640 Wp, 8 kW three-phase inverter'],
  ['ONGRID-8-32KW', 'On-grid', 'On-grid', 'NDCR', 640, 8, 8.32, 13, 8, 'Three Phase', 0, [196482, 250096, 301036, 335360, 346145], 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 10', '8.32 kW, 13 × 640 Wp, 8 kW three-phase inverter'],
  ['ONGRID-9-6KW', 'On-grid', 'On-grid', 'NDCR', 640, 8, 9.6, 15, 8, 'Three Phase', 0, [217349, 276047, 329503, 366878, 378204], 'CP ONGRID PRICE LIST -N SUBSIDY -640WP.pdf, page 1, row 11', '9.6 kW, 15 × 640 Wp, 8 kW three-phase inverter']
].map(([id, systemType, sourceSystemType, panelClassification, panelWattageWp, nominalCapacityKw, actualSolarCapacityKw, panelQuantity, inverterCapacityKw, phase, batteryQuantity, prices, source, row]) => ({
  id,
  systemType,
  ...(sourceSystemType === 'Hybrid' ? { sourceSystemType } : {}),
  panelClassification,
  panelWattageWp,
  nominalCapacityKw,
  actualSolarCapacityKw,
  panelQuantity,
  inverterCapacityKw,
  phase,
  ...(batteryQuantity ? { batteryVoltage: 51, batteryCapacityAh: 100, batteryQuantity } : {}),
  prices,
  source,
  row
}));

const ALL_SOLAR_CASES = [...SOLAR_CASES, ...ADDITIONAL_SOLAR_CASES];

const PARTNER_PRICES = {
  'ONGRID-3KW': [69820, 98901, 116175, 128256, 132649],
  'ONGRID-5KW': [102788, 137086, 163443, 182772, 189801],
  'ONGRID-10KW': [207074, 260436, 311450, 345426, 355722],
  'OFFGRID-3KW': [192765, 225842, 243413, 257324, 259887],
  'OFFGRID-5KW': [233396, 264905, 292434, 311763, 317620],
  'OFFGRID-10KW': [396386, 449667, 498649, 536703, 548234],
  'ONGRID-DCR-3KW': [98056, 127938, 143382, 154707, 158826],
  'ONGRID-DCR-4-8KW-1PH': [147966, 178419, 203130, 221251, 228206],
  'ONGRID-DCR-4-8KW-3PH': [169577, 209920, 233201, 251631, 260417],
  'ONGRID-DCR-5-4KW-1PH': [168792, 203779, 228306, 253909, 261940],
  'ONGRID-DCR-5-4KW-3PH': [184595, 225642, 253441, 276916, 283093],
  'ONGRID-DCR-9KW': [282298, 335659, 381991, 415968, 426264],
  'OFFGRID-DCR-3KW': [221001, 254078, 270551, 281877, 285995],
  'OFFGRID-DCR-5-4KW-1PH': [278573, 310083, 335891, 354012, 359503],
  'OFFGRID-DCR-5-4KW-3PH': [343654, 385155, 408218, 426339, 431831],
  'OFFGRID-DCR-10KW': [501873, 555155, 604164, 642671, 654339],
  'OFFGRID-DCR-15KW': [733689, 797713, 869785, 926413, 943573],
  'OFFGRID-5-12KW-3PH': [298477, 339978, 364578, 383907, 389765],
  'OFFGRID-8-32KW': [359403, 410804, 451453, 478277, 486926],
  'OFFGRID-15-36KW': [583024, 647048, 723215, 776983, 794143],
  'OFFGRID-DCR-8-4KW': [447949, 499350, 538557, 567098, 575746],
  'ONGRID-DCR-2-4KW': [80428, 111797, 126326, 135386, 138681],
  'ONGRID-DCR-4-2KW-1PH': [132834, 163287, 184909, 200765, 206714],
  'ONGRID-DCR-4-2KW-3PH': [151429, 194003, 214469, 229604, 236091],
  'ONGRID-DCR-6KW': [203882, 247308, 278196, 299589, 306567],
  'ONGRID-DCR-7-2KW': [234874, 279124, 324440, 349676, 359858],
  'ONGRID-DCR-8-4KW': [267166, 317851, 362627, 394132, 403742],
  'ONGRID-2-56KW': [57840, 90009, 104652, 114317, 117831],
  'ONGRID-4-48KW-1PH': [93304, 123757, 146820, 163733, 170066],
  'ONGRID-4-48KW-3PH': [114187, 155434, 178577, 193293, 201640],
  'ONGRID-5-12KW-3PH': [133770, 174817, 204469, 229509, 236099],
  'ONGRID-6-4KW': [147410, 190836, 223783, 232958, 254122],
  'ONGRID-7-68KW': [167107, 213073, 259144, 288138, 296924],
  'ONGRID-8-32KW': [178620, 227360, 273669, 304873, 314677],
  'ONGRID-9-6KW': [197590, 250951, 299549, 333525, 343821]
};

const PRICE_SCOPES = [
  { id: 'SCOPE-KIT', name: 'Solar Kit Only', supplyScope: 'Solar Kit Only' },
  { id: 'SCOPE-BOS', name: 'Solar Kit + BOS (without structure and I&C)', supplyScope: 'Solar Kit + BOS' },
  { id: 'STRUCTURE-MINI-RAIL', name: 'Mini Rail Structure with I&C', supplyScope: 'Solar Kit + BOS' },
  { id: 'STRUCTURE-STANDARD', name: 'Standard Structure with I&C', supplyScope: 'Solar Kit + BOS' },
  { id: 'STRUCTURE-HIGH-RAISED', name: 'High Raised Structure with I&C', supplyScope: 'Solar Kit + BOS' }
];

function kitName(item) {
  const type = item.systemType === 'Off-grid' ? 'Off-grid test (hybrid source)' : 'On-grid';
  return `${type} ${item.panelClassification} ${item.panelWattageWp} Wp · ${item.actualSolarCapacityKw} kWp (nominal ${item.nominalCapacityKw} kW)`;
}

function batteryConfiguration(item) {
  return item.batteryQuantity
    ? `${item.batteryVoltage} V ${item.batteryCapacityAh} Ah × ${item.batteryQuantity}`
    : '';
}

function sourceCableSpecifications(item) {
  const singlePhase = item.phase === 'Single Phase';
  return {
    dcLengthM: 50,
    dcLabel: '25+25 m',
    acLengthM: singlePhase ? 70 : 40,
    acLabel: singlePhase ? '35+35 m' : '40 m',
    earthLengthM: 80,
    earthLabel: '80 m'
  };
}

function kitItems(item) {
  const items = referenceSolarKitMaterials({
    panelWattageWp: item.panelWattageWp,
    panelQuantity: item.panelQuantity,
    inverterCapacityKw: item.inverterCapacityKw
  });
  const isHybrid = item.sourceSystemType === 'Hybrid';
  const singlePhase = item.phase === 'Single Phase';
  const hasDcdb = !isHybrid || singlePhase;
  const cableSpecifications = sourceCableSpecifications(item);
  items[1] = {
    description: isHybrid ? 'Solar Hybrid Inverter' : 'Solar On-Grid Tie Inverter',
    make: '',
    capacity: `${item.inverterCapacityKw}kW ${singlePhase ? 'single phase' : '3phase'} inverter`,
    quantity: '1 no.'
  };
  if (!hasDcdb) items.splice(4, 1);
  const dcdbIndex = hasDcdb ? 4 : -1;
  const cableStartIndex = hasDcdb ? 5 : 4;
  items[cableStartIndex] = {
    description: 'DC cables',
    make: 'Polycab/Siechem',
    capacity: cableSpecifications.dcLabel,
    quantity: `${cableSpecifications.dcLengthM} m`
  };
  items[cableStartIndex + 1] = {
    description: 'AC cables',
    make: 'Polycab/Siechem',
    capacity: cableSpecifications.acLabel,
    quantity: `${cableSpecifications.acLengthM} m`
  };
  items[cableStartIndex + 2] = {
    description: 'Earthing Kits / Earth bit',
    make: 'Gravin',
    capacity: 'As per design',
    quantity: '3 nos.'
  };
  items[cableStartIndex + 3] = {
    description: 'Other accessories (bolt, nut, connectors, etc.)',
    make: '',
    capacity: 'As per design',
    quantity: '1 lot'
  };
  items.splice(cableStartIndex + 2, 0, {
    description: 'Earth cable',
    make: '',
    capacity: cableSpecifications.earthLabel,
    quantity: `${cableSpecifications.earthLengthM} m`
  }, {
    description: 'Lightning arrester, 1 m without mast',
    make: '',
    capacity: '1 m without mast',
    quantity: '1 no.'
  });
  items.splice(4, 0, {
    description: 'AC distribution box (ACDB)',
    make: '',
    capacity: 'As per design',
    quantity: '1 no.'
  });
  if (dcdbIndex >= 0) {
    items[5] = {
      description: 'DC Combiner Box (DCDB)',
      make: 'SWIFT Europa',
      capacity: 'As per design',
      quantity: '1 no.'
    };
  }
  items.splice(3, 1);
  if (item.batteryQuantity) {
    items.push({
      description: `${item.batteryVoltage} V ${item.batteryCapacityAh} Ah battery`,
      make: '',
      capacity: '',
      quantity: `${item.batteryQuantity} no.`
    });
  }
  return items;
}

function createKit(item, createdAt) {
  return {
    id: `DEMO-KIT-${item.id}`,
    name: kitName(item),
    systemType: item.systemType,
    pricing: [],
    items: kitItems(item),
    materialsTemplateVersion: 1,
    shared: true,
    createdAt,
    sourceReference: item.source,
    sourceRow: item.row,
    priceBasis: 'Material-only template; capacity and customer selling price are configured in Solar Packages & Pricing',
    demoNote: item.systemType === 'Off-grid'
      ? 'The supplied source is a hybrid-system price list. This Off-grid type is for demo coverage; verify inverter off-grid operation and system design before customer quoting.'
      : 'Demo price-list entry. Verify current supplier pricing and applicable tax before customer quoting.'
  };
}

function systemConfiguration(item, createdAt) {
  const systemLabel = item.systemType === 'Off-grid' ? 'Off-grid demo (Hybrid source)' : item.systemType;
  const batteryLabel = item.batteryQuantity
    ? `${item.batteryVoltage} V ${item.batteryCapacityAh} Ah × ${item.batteryQuantity}`
    : '';
  return {
    id: `DEMO-SYSTEM-${item.id}`,
    name: `${systemLabel} ${item.actualSolarCapacityKw} kWp · ${item.panelQuantity} × ${item.panelWattageWp} Wp ${item.panelClassification} · ${item.inverterCapacityKw} kW ${item.phase}${batteryLabel ? ` · ${batteryLabel} battery` : ''}`,
    systemType: item.systemType,
    sourceSystemType: item.sourceSystemType || item.systemType,
    panelClassification: item.panelClassification,
    nominalCapacityKw: item.nominalCapacityKw,
    panelWattageWp: item.panelWattageWp,
    panelQuantity: item.panelQuantity,
    actualSolarCapacityKw: item.actualSolarCapacityKw,
    inverterCapacityKw: item.inverterCapacityKw,
    inverterQuantity: 1,
    phase: item.phase,
    batteryVoltage: item.batteryVoltage || '',
    batteryCapacityAh: item.batteryCapacityAh || '',
    batteryQuantity: item.batteryQuantity || '',
    batteryStorageCapacityKwh: item.batteryQuantity
      ? Math.round(item.batteryVoltage * item.batteryCapacityAh * item.batteryQuantity / 1000 * 100) / 100
      : '',
    status: 'Active',
    shared: true,
    createdAt,
    sourceReference: item.source,
    sourceRow: item.row
  };
}

const MATERIALS = [
  {
    id: 'DEMO-MAT-PV-640', materialCategory: 'Solar PV Module', description: 'Solar PV Module',
    make: 'EVVO Approval Brand', capacity: '640+Wp', capacityKwp: 0.64, uom: 'Nos.', systemCompatibility: 'Both',
    panelClassification: 'NDCR', customerUnitPrice: 18000
  },
  {
    id: 'DEMO-MAT-PV-600', materialCategory: 'Solar PV Module', description: 'Solar PV Module',
    make: '', capacity: '600Wp', capacityKwp: 0.6, uom: 'Nos.', systemCompatibility: 'Both',
    panelClassification: 'DCR', customerUnitPrice: 17500
  },
  {
    id: 'DEMO-MAT-MONITORING', materialCategory: 'Monitoring Device', description: 'Monitoring device',
    make: '', capacity: 'Included', uom: '', systemCompatibility: 'Both', customerUnitPrice: 6500
  },
  {
    id: 'DEMO-MAT-BATTERY-51V', materialCategory: 'Lithium Battery', description: 'Lithium Battery',
    make: 'EVVO Max', capacity: '51V/100ah', uom: 'Nos.', systemCompatibility: 'Hybrid', customerUnitPrice: 85000
  },
  {
    id: 'DEMO-MAT-BATTERY-COMBINER', materialCategory: 'Battery Combiner Box', description: 'Battery Combiner Box',
    make: 'SWIFT Europa', capacity: 'As per design', uom: '', systemCompatibility: 'Hybrid', customerUnitPrice: 12000
  },
  {
    id: 'DEMO-MAT-DCDB', materialCategory: 'DC Combiner Box', description: 'Dc Combiner Box',
    make: 'SWIFT Europa', capacity: 'As per design', uom: 'Nos.', systemCompatibility: 'Both', customerUnitPrice: 8500
  },
  {
    id: 'DEMO-MAT-ACDB', materialCategory: 'AC Distribution Box', description: 'AC distribution box (ACDB)',
    make: '', capacity: 'As per design', uom: 'Nos.', systemCompatibility: 'Both', customerUnitPrice: 7500
  },
  {
    id: 'DEMO-MAT-DC-CABLE', materialCategory: 'DC Cable', description: 'DC cables',
    make: 'Polycab/Siechem', capacity: '25+25 m', uom: 'm', systemCompatibility: 'Both', customerUnitPrice: 110
  },
  {
    id: 'DEMO-MAT-AC-CABLE', materialCategory: 'AC Cable', description: 'AC cables',
    make: 'Polycab/Siechem', capacity: 'Single phase: 35+35 m; three phase: 40 m', uom: 'm', systemCompatibility: 'Both', customerUnitPrice: 145
  },
  {
    id: 'DEMO-MAT-EARTHING-KIT', materialCategory: 'Earthing Kit', description: 'Earthing Kits',
    make: 'Gravin', capacity: '3 Nos.', uom: 'Nos.', systemCompatibility: 'Both', customerUnitPrice: 4500
  },
  {
    id: 'DEMO-MAT-EARTH-CABLE', materialCategory: 'Earthing Cable', description: 'Earth cable',
    make: '', capacity: '80 m', uom: 'm', systemCompatibility: 'Both', customerUnitPrice: 75
  },
  {
    id: 'DEMO-MAT-LIGHTNING-ARRESTER', materialCategory: 'Lightning Arrester', description: 'Lightning arrester, 1 m without mast',
    make: '', capacity: '1 m without mast', uom: 'Nos.', systemCompatibility: 'Both', customerUnitPrice: 6800
  },
  {
    id: 'DEMO-MAT-ACCESSORIES', materialCategory: 'Other Accessories', description: 'Other accessories (bolt, nut, connectors, etc.)',
    make: '', capacity: 'As per design', uom: 'Lot', systemCompatibility: 'Both', customerUnitPrice: 5000
  }
];

function inverterMaterial(item, createdAt) {
  const isHybrid = item.systemType === 'Off-grid' || item.sourceSystemType === 'Hybrid';
  const systemType = isHybrid ? 'HYBRID' : 'ONGRID';
  const phaseCode = item.phase === 'Single Phase' ? '1PH' : '3PH';
  return {
    id: `DEMO-MAT-INV-${systemType}-${item.inverterCapacityKw}-${phaseCode}`,
    materialCode: `DEMO-MAT-INV-${systemType}-${item.inverterCapacityKw}-${phaseCode}`,
    materialCategory: isHybrid ? 'Hybrid Inverter' : 'On-grid Inverter',
    productCategory: 'Standard',
    pricingBasis: defaultMaterialPricingBasis(isHybrid ? 'Hybrid Inverter' : 'On-grid Inverter'),
    description: isHybrid ? 'Solar Hybrid Inverter' : 'Solar On-Grid Tie Inverter',
    make: !isHybrid && item.inverterCapacityKw === 10 && item.phase === 'Three Phase' ? 'EVVO' : '',
    model: '',
    capacity: `${item.inverterCapacityKw}kW ${item.phase === 'Three Phase' ? '3phase' : 'single phase'} inverter`,
    capacityKwh: Number(item.inverterCapacityKw),
    specification: '',
    uom: 'Nos.',
    panelClassification: '',
    systemCompatibility: isHybrid ? 'Hybrid' : 'On-grid',
    productWarranty: '',
    performanceWarranty: '',
    customerUnitPrice: (isHybrid
      ? ({ 3: 8000, 5: 7500, 10: 7000, 15: 6800 }[Number(item.inverterCapacityKw)] || 7000)
      : ({ 3: 5500, 5: 5200, 8: 4700, 10: 4500 }[Number(item.inverterCapacityKw)] || 5000)),
    pricingNote: 'Illustrative demo test selling rate; not a supplier quote.',
    displayInQuotation: true,
    status: 'Active',
    shared: true,
    createdAt
  };
}

function bomItems(item, scope = PRICE_SCOPES[0]) {
  const isHybridSystem = item.systemType === 'Off-grid' || item.sourceSystemType === 'Hybrid';
  const inverterSystem = isHybridSystem ? 'HYBRID' : 'ONGRID';
  const inverterPhase = item.phase === 'Single Phase' ? '1PH' : '3PH';
  const inverterMaterialId = `DEMO-MAT-INV-${inverterSystem}-${item.inverterCapacityKw}-${inverterPhase}`;
  const includesBos = scope.id !== 'SCOPE-KIT';
  const cableSpecifications = sourceCableSpecifications(item);
  const hasDcdb = !isHybridSystem || item.phase === 'Single Phase';
  const items = [
    {
      id: `${item.id}-PV`,
      materialId: `DEMO-MAT-PV-${item.panelWattageWp}`,
      description: 'Solar PV Module',
      quantityMode: 'Formula',
      formula: 'Panel Quantity',
      make: item.panelWattageWp === 640 ? 'EVVO Approval Brand' : '',
      capacity: `${item.panelWattageWp}+Wp`,
      mandatory: true,
      displayOrder: 1
    },
    {
      id: `${item.id}-INV`,
      materialId: inverterMaterialId,
      description: isHybridSystem ? 'Solar Hybrid Inverter' : 'Solar On-Grid Tie Inverter',
      quantityMode: 'Formula',
      formula: 'Inverter Quantity',
      make: !isHybridSystem && item.inverterCapacityKw === 10 && item.phase === 'Three Phase' ? 'EVVO' : '',
      capacity: `${item.inverterCapacityKw}kW ${item.phase === 'Three Phase' ? '3phase' : 'single phase'} inverter`,
      mandatory: true,
      displayOrder: 2
    }
  ];
  items.push({
    id: `${item.id}-MONITORING`,
    materialId: 'DEMO-MAT-MONITORING',
    description: 'Monitoring device',
    quantityMode: 'Design',
    mandatory: false,
    displayOrder: 3
  });
  if (item.batteryQuantity) {
    items.push({
      id: `${item.id}-BATTERY`,
      materialId: 'DEMO-MAT-BATTERY-51V',
      description: 'Lithium Battery',
      quantityMode: 'Formula',
      formula: 'Battery Quantity',
      make: 'EVVO Max',
      capacity: `${item.batteryVoltage}V/${item.batteryCapacityAh}ah`,
      mandatory: true,
      displayOrder: 4
    });
    items.push({
      id: `${item.id}-BATTERY-COMBINER`,
      materialId: 'DEMO-MAT-BATTERY-COMBINER',
      description: 'Battery Combiner Box',
      quantityMode: 'Design',
      mandatory: false,
      displayOrder: 5
    });
  }
  items.push({
    id: `${item.id}-ACDB`,
    materialId: 'DEMO-MAT-ACDB',
    description: 'AC distribution box (ACDB)',
    quantityMode: 'Fixed',
    quantity: 1,
    mandatory: true,
    displayOrder: 3
  });
  if (hasDcdb) {
    items.push({
      id: `${item.id}-DCDB`,
      materialId: 'DEMO-MAT-DCDB',
      description: 'Dc Combiner Box',
      quantityMode: 'Fixed',
      quantity: 1,
      mandatory: true,
      displayOrder: 5
    });
  }
  if (includesBos) {
    items.push(
      {
        id: `${item.id}-DC-CABLE`,
        materialId: 'DEMO-MAT-DC-CABLE',
        description: 'DC cables',
        capacity: cableSpecifications.dcLabel,
        quantityMode: 'Fixed',
        quantity: cableSpecifications.dcLengthM,
        mandatory: true,
        displayOrder: 6
      },
      {
        id: `${item.id}-AC-CABLE`,
        materialId: 'DEMO-MAT-AC-CABLE',
        description: 'AC cables',
        capacity: cableSpecifications.acLabel,
        quantityMode: 'Fixed',
        quantity: cableSpecifications.acLengthM,
        mandatory: true,
        displayOrder: 7
      },
      {
        id: `${item.id}-EARTH-CABLE`,
        materialId: 'DEMO-MAT-EARTH-CABLE',
        description: 'Earth cable',
        capacity: cableSpecifications.earthLabel,
        quantityMode: 'Fixed',
        quantity: cableSpecifications.earthLengthM,
        mandatory: true,
        displayOrder: 8
      },
      {
        id: `${item.id}-EARTHING`,
        materialId: 'DEMO-MAT-EARTHING-KIT',
        description: 'Earthing Kits / Earth bit',
        quantityMode: 'Fixed',
        quantity: 3,
        mandatory: true,
        displayOrder: 9
      },
      {
        id: `${item.id}-LIGHTNING-ARRESTER`,
        materialId: 'DEMO-MAT-LIGHTNING-ARRESTER',
        description: 'Lightning arrester, 1 m without mast',
        quantityMode: 'Fixed',
        quantity: 1,
        mandatory: true,
        displayOrder: 10
      },
      {
        id: `${item.id}-ACCESSORIES`,
        materialId: 'DEMO-MAT-ACCESSORIES',
        description: 'Other accessories (bolt, nut, connectors, etc.)',
        quantityMode: 'Fixed',
        quantity: 1,
        mandatory: true,
        displayOrder: 11
      }
    );
  }
  return items;
}

function createBom(item, scope, category, createdAt) {
  const systemLabel = item.systemType === 'Off-grid' ? 'Off-grid demo (Hybrid source)' : item.systemType;
  const categorySuffix = category.id === 'KIT-STANDARD' ? '' : `-${category.id}`;
  const scopeSuffix = scope.id === 'SCOPE-KIT' ? '' : `-${scope.id}`;
  return {
    id: `DEMO-BOM-${item.id}${categorySuffix}${scopeSuffix}`,
    name: `${category.name}${categorySuffix ? ' test copy' : ''} · ${systemLabel} ${item.panelClassification} ${item.actualSolarCapacityKw} kWp · ${scope.name} BOM`,
    kitCategoryId: category.id,
    systemType: item.systemType,
    panelClassification: item.panelClassification,
    systemConfigurationId: `DEMO-SYSTEM-${item.id}`,
    phase: item.phase,
    structureConfigurationId: scope.id,
    supplyScope: scope.supplyScope,
    batteryConfiguration: batteryConfiguration(item),
    items: bomItems(item, scope),
    status: 'Active',
    shared: true,
    createdAt,
    sourceReference: item.source,
    sourceRow: item.row,
    demoNote: categorySuffix
      ? 'Test copy of the source-list BOM. The PDFs do not define separate budgetary, standard and premium material tiers.'
      : ''
  };
}

function createSolarPackage(item, scope, category, price, createdAt) {
  const systemLabel = item.systemType === 'Off-grid' ? 'Off-grid demo (Hybrid source)' : item.systemType;
  const categorySuffix = category.id === 'KIT-STANDARD' ? '' : `-${category.id}`;
  const scopeSuffix = scope.id === 'SCOPE-KIT' ? '' : `-${scope.id}`;
  const sellingPrice = price;
  return {
    id: `DEMO-PACKAGE-${item.id}${categorySuffix}${scopeSuffix}`,
    name: `${category.name}${categorySuffix ? ' test copy' : ''} · ${systemLabel} ${item.panelClassification} ${item.nominalCapacityKw} kW · ${scope.name}`,
    description: `Demo ${item.actualSolarCapacityKw} kWp package at the source-list price before GST; verify system compatibility before quoting.`,
    kitCategoryId: category.id,
    systemConfigurationId: `DEMO-SYSTEM-${item.id}`,
    systemType: item.systemType,
    nominalCapacityKw: item.nominalCapacityKw,
    actualSolarCapacityKw: item.actualSolarCapacityKw,
    panelClassification: item.panelClassification,
    phase: item.phase,
    batteryConfiguration: batteryConfiguration(item),
    structureConfigurationId: scope.id,
    structureName: scope.name,
    supplyScope: scope.supplyScope,
    bomTemplateId: `DEMO-BOM-${item.id}${categorySuffix}${scopeSuffix}`,
    channelPartnerPrice: PARTNER_PRICES[item.id][PRICE_SCOPES.indexOf(scope)],
    customerSellingPrice: sellingPrice,
    gstProfileId: scope.id === 'SCOPE-KIT' ? 'DEMO-GST-SOLAR-KIT' : 'DEMO-GST-COMPLETE-PROJECT',
    gstInclusion: 'Exclusive',
    effectiveFrom: '',
    effectiveTo: '',
    status: 'Active',
    shared: true,
    createdAt,
    sourceReference: item.source,
    sourceRow: item.row,
    sourceScope: scope.name,
    priceBasis: 'Source-list package price before GST; the source does not provide component-level unit prices.',
    demoNote: categorySuffix
      ? 'Test copy of the source-list package. The PDFs do not provide tier-specific rates; configure distinct category prices before customer quoting.'
      : ''
  };
}

function inventoryBomTemplate(id, name, panelProductId, inverterProductId, systemType, panelClassification, nominalCapacityKw, acCableProductId, createdAt) {
  const items = [
    { id: `${id}-PANEL`, productId: panelProductId, quantityMode: 'Formula', formula: 'Panel Quantity', mandatory: true },
    { id: `${id}-INVERTER`, productId: inverterProductId, quantityMode: 'Formula', formula: 'Inverter Quantity', mandatory: true },
    { id: `${id}-MONITORING`, productId: 'SKU-3KW-MONITORING', quantityMode: 'Fixed', quantity: 1, mandatory: false },
    { id: `${id}-ACDB`, productId: 'SKU-3KW-ACDB', quantityMode: 'Fixed', quantity: 1, mandatory: true },
    { id: `${id}-DCDB`, productId: 'SKU-3KW-DCDB', quantityMode: 'Fixed', quantity: 1, mandatory: true },
    { id: `${id}-DC-CABLE`, productId: 'SKU-3KW-DC-CABLE', quantityMode: 'Fixed', quantity: 50, mandatory: true },
    { id: `${id}-AC-CABLE`, productId: acCableProductId, quantityMode: 'Fixed', quantity: acCableProductId.endsWith('3PH') ? 40 : 70, mandatory: true },
    { id: `${id}-EARTH-CABLE`, productId: 'SKU-3KW-EARTH-CABLE', quantityMode: 'Fixed', quantity: 80, mandatory: true },
    { id: `${id}-EARTHING`, productId: 'SKU-3KW-EARTHING-KIT', quantityMode: 'Fixed', quantity: 3, mandatory: true },
    { id: `${id}-LIGHTNING-ARRESTER`, productId: 'SKU-3KW-LIGHTNING-ARRESTER', quantityMode: 'Fixed', quantity: 1, mandatory: true },
    { id: `${id}-ACCESSORIES`, productId: 'SKU-3KW-ACCESSORIES', quantityMode: 'Fixed', quantity: 1, mandatory: true }
  ].map((item, index) => ({ ...item, displayOrder: index + 1 }));

  return {
    id,
    name,
    systemType,
    panelClassification,
    nominalCapacityKw,
    items,
    status: 'Active',
    shared: true,
    createdAt,
    demoNote: 'Illustrative on-grid demo template; confirm equipment compatibility, protection and cable sizing before quoting.'
  };
}

function demoInventoryPriceSlabs(rates) {
  return [
    { minimumQuantity: 1, maximumQuantity: 5, pricePerKw: rates[0] },
    { minimumQuantity: 5.01, maximumQuantity: 10, pricePerKw: rates[1] },
    { minimumQuantity: 10.01, maximumQuantity: 25, pricePerKw: rates[2] }
  ];
}

export function createDemoInventoryProducts(demoSolarData) {
  const products = [
    { id: 'SKU-PANEL-550', name: '550W Mono PERC Solar Panel', category: 'Solar Panel', brand: 'EVVO', panelCapacityWp: 550, panelClassification: '', unit: 'piece', quantityPerSystem: 1, unitRate: 11750, priceSlabs: demoInventoryPriceSlabs([21100, 20200, 19400]), quantity: 96 },
    { id: 'SKU-3KW-NDCR-PANEL', materialId: 'DEMO-MAT-PV-640', name: '640 Wp Solar Panel (NDCR)', category: 'Solar Panel', solarCapacityKw: 3, panelCapacityWp: 640, panelClassification: 'NDCR', brand: 'EVVO', unit: 'piece', quantityPerSystem: 1, unitRate: 16950, priceSlabs: demoInventoryPriceSlabs([27800, 26600, 25400]) },
    { id: 'SKU-3KW-DCR-PANEL', materialId: 'DEMO-MAT-PV-600', name: '600 Wp Solar Panel (DCR)', category: 'Solar Panel', solarCapacityKw: 3, panelCapacityWp: 600, panelClassification: 'DCR', brand: 'EVVO', unit: 'piece', quantityPerSystem: 1, unitRate: 15850, priceSlabs: demoInventoryPriceSlabs([26300, 25100, 23900]) },
    { id: 'SKU-3KW-INV-ONGRID-SP', materialId: 'DEMO-MAT-INV-ONGRID-3-1PH', name: 'Single-Phase On-Grid Inverter', category: 'Inverter', solarCapacityKw: 3, brand: 'EVVO MAX', unit: 'piece', quantityPerSystem: 1, unitRate: 28400 },
    { id: 'SKU-5KW-INV-ONGRID-SP', materialId: 'DEMO-MAT-INV-ONGRID-5-1PH', name: '5 kW Single-Phase On-Grid Inverter', category: 'Inverter', solarCapacityKw: 5, brand: 'EVVO MAX', unit: 'piece', quantityPerSystem: 1, unitRate: 39750 },
    { id: 'SKU-5KW-INV-ONGRID-3PH', materialId: 'DEMO-MAT-INV-ONGRID-5-3PH', name: '5 kW Three-Phase On-Grid Inverter', category: 'Inverter', solarCapacityKw: 5, brand: 'EVVO MAX', unit: 'piece', quantityPerSystem: 1, unitRate: 43850 },
    { id: 'SKU-3KW-MONITORING', materialId: 'DEMO-MAT-MONITORING', name: 'Monitoring Device', category: 'Balance of System', solarCapacityKw: 3, brand: 'EVVO', unit: 'piece', quantityPerSystem: 1, unitRate: 7350 },
    { id: 'SKU-3KW-ACDB', materialId: 'DEMO-MAT-ACDB', name: 'AC Distribution Box', category: 'Balance of System', solarCapacityKw: 3, brand: 'SWIFT Europa', unit: 'piece', quantityPerSystem: 1, unitRate: 8150 },
    { id: 'SKU-3KW-DCDB', materialId: 'DEMO-MAT-DCDB', name: 'DC Combiner Box', category: 'Balance of System', solarCapacityKw: 3, brand: 'SWIFT Europa', unit: 'piece', quantityPerSystem: 1, unitRate: 9250 },
    { id: 'SKU-3KW-DC-CABLE', materialId: 'DEMO-MAT-DC-CABLE', name: 'DC Cable (25+25 m)', category: 'Balance of System', solarCapacityKw: 3, brand: 'Polycab/Siechem', unit: 'meter', quantityPerSystem: 50, unitRate: 125 },
    { id: 'SKU-3KW-AC-CABLE', materialId: 'DEMO-MAT-AC-CABLE', name: 'AC Cable · Single phase (35+35 m)', category: 'Balance of System', solarCapacityKw: 3, phase: 'Single Phase', brand: 'Polycab/Siechem', unit: 'meter', quantityPerSystem: 70, unitRate: 165 },
    { id: 'SKU-3KW-EARTH-CABLE', materialId: 'DEMO-MAT-EARTH-CABLE', name: 'Earth Cable', category: 'Balance of System', solarCapacityKw: 3, brand: 'Polycab', unit: 'meter', quantityPerSystem: 80, unitRate: 92 },
    { id: 'SKU-3KW-EARTHING-KIT', materialId: 'DEMO-MAT-EARTHING-KIT', name: 'Earth bit (3 Nos.)', category: 'Balance of System', solarCapacityKw: 3, brand: 'Gravin', unit: 'Nos.', quantityPerSystem: 3, unitRate: 5150 },
    { id: 'SKU-3KW-LIGHTNING-ARRESTER', materialId: 'DEMO-MAT-LIGHTNING-ARRESTER', name: 'Lightning arrester (1 m without mast)', category: 'Balance of System', solarCapacityKw: 3, brand: 'EXCEL', unit: 'Nos.', quantityPerSystem: 1, unitRate: 7250 },
    { id: 'SKU-3KW-ACCESSORIES', materialId: 'DEMO-MAT-ACCESSORIES', name: 'Other accessories (bolt, nut, connectors, etc.)', category: 'Balance of System', solarCapacityKw: 3, brand: '', unit: 'lot', quantityPerSystem: 1, unitRate: 6350 },
    { id: 'SKU-3KW-AC-CABLE-3PH', materialId: 'DEMO-MAT-AC-CABLE', name: 'AC Cable · Three phase (40 m)', category: 'Balance of System', solarCapacityKw: 3, phase: 'Three Phase', brand: 'Polycab/Siechem', unit: 'meter', quantityPerSystem: 40, unitRate: 172 },
    { id: 'SKU-3KW-STRUCTURE-STANDARD', name: 'Standard Mounting Structure (North 4 ft / South 2.5 ft)', category: 'Structure', brand: 'GI', unit: 'set', quantityPerSystem: 1, unitRate: 25800, priceSlabs: demoInventoryPriceSlabs([7950, 7650, 7350]) },
    { id: 'SKU-3KW-STRUCTURE-HIGH-RAISED', name: 'High Raised Mounting Structure (North 8.5 ft / South 7 ft)', category: 'Structure', brand: 'GI', unit: 'set', quantityPerSystem: 1, unitRate: 34600, priceSlabs: demoInventoryPriceSlabs([10600, 10200, 9800]) },
    { id: 'SKU-3KW-STRUCTURE-MINI-RAIL', name: 'Mini Rail Structure', category: 'Structure', brand: 'GI', unit: 'set', quantityPerSystem: 1, unitRate: 19450, priceSlabs: demoInventoryPriceSlabs([5980, 5740, 5510]) }
  ];

  return products.map(product => {
    const material = demoSolarData.configurations.materialMaster.find(item => item.id === product.materialId);
    const { materialId, ...inventoryProduct } = product;
    return {
      ...inventoryProduct,
      brand: inventoryProduct.brand ?? material?.make ?? '',
      quantity: inventoryProduct.quantity ?? 10,
      lowStockAt: 0,
      gstRate: DEMO_GST_RATE,
      priceSlabs: inventoryProduct.priceSlabs || [],
      shared: true,
      assignedTo: 'demo-admin',
      createdBy: 'demo-admin'
    };
  });
}

export function createDemoSolarData(createdAt = new Date().toISOString()) {
  const configurations = createDefaultQuotationConfigurations(createdAt);
  configurations.demoMaterialMasterVersion = 9;
  configurations.materialMaster = [];
  configurations.systemConfigurations = ALL_SOLAR_CASES.map(item => systemConfiguration(item, createdAt));
  configurations.bomTemplates = [
    inventoryBomTemplate('DEMO-BOM-INVENTORY-ONGRID-DCR-3KW', 'On-grid DCR 3 kW BOM', 'SKU-3KW-DCR-PANEL', 'SKU-3KW-INV-ONGRID-SP', 'On-grid', 'DCR', 3, 'SKU-3KW-AC-CABLE', createdAt),
    inventoryBomTemplate('DEMO-BOM-INVENTORY-ONGRID-NDCR-3KW', 'On-grid NDCR 3 kW BOM', 'SKU-3KW-NDCR-PANEL', 'SKU-3KW-INV-ONGRID-SP', 'On-grid', 'NDCR', 3, 'SKU-3KW-AC-CABLE', createdAt),
    inventoryBomTemplate('DEMO-BOM-INVENTORY-ONGRID-DCR-5KW', 'On-grid DCR 5 kW BOM', 'SKU-3KW-DCR-PANEL', 'SKU-5KW-INV-ONGRID-SP', 'On-grid', 'DCR', 5, 'SKU-3KW-AC-CABLE', createdAt),
    inventoryBomTemplate('DEMO-BOM-INVENTORY-ONGRID-NDCR-5KW', 'On-grid NDCR 5 kW BOM', 'SKU-3KW-NDCR-PANEL', 'SKU-5KW-INV-ONGRID-3PH', 'On-grid', 'NDCR', 5, 'SKU-3KW-AC-CABLE-3PH', createdAt)
  ];
  configurations.customerPriceBooks = [];
  configurations.solarPackages = [];
  configurations.paymentTemplates = configurations.paymentTemplates.map(template => ({
    ...template,
    status: 'Active'
  }));
  configurations.gstProfiles.push(
    {
      id: 'DEMO-GST-SOLAR-KIT',
      name: 'Source list · Solar kit (96% at 5%, 4% at 18%)',
      allocations: [
        { name: 'Solar kit material', allocationPercent: 96, gstRate: 5 },
        { name: 'BOS', allocationPercent: 4, gstRate: 18 }
      ],
      effectiveFrom: '',
      effectiveTo: '',
      status: 'Active',
      shared: true,
      createdAt,
      demoNote: 'GST is extra in the supplied price lists; verify applicable statutory treatment.'
    },
    {
      id: 'DEMO-GST-COMPLETE-PROJECT',
      name: 'Source list · Kit + BOS / project (70% at 5%, 30% at 18%)',
      allocations: [
        { name: 'Solar project material', allocationPercent: 70, gstRate: 5 },
        { name: 'BOS', allocationPercent: 30, gstRate: 18 }
      ],
      effectiveFrom: '',
      effectiveTo: '',
      status: 'Active',
      shared: true,
      createdAt,
      demoNote: 'GST is extra in the supplied price lists; verify applicable statutory treatment.'
    }
  );
  return {
    solarKits: ALL_SOLAR_CASES.map(item => createKit(item, createdAt)),
    configurations
  };
}
