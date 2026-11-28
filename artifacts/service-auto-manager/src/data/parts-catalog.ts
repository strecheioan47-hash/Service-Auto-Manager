export const partsCatalog: Record<string, string[]> = {
  'Uleiuri și lichide': [
    'Ulei motor 5W-30',
    'Ulei motor 5W-40',
    'Ulei motor 0W-20',
    'Ulei motor 0W-30',
    'Ulei motor 10W-40',
    'Ulei motor 15W-40',
    'Ulei cutie de viteze manuală',
    'Ulei cutie automată (ATF)',
    'Ulei punte / diferențial',
    'Lichid de frână DOT 4',
    'Lichid de frână DOT 5.1',
    'Antigel / lichid răcire',
    'Lichid parbriz (spălător parbriz)',
    'AdBlue'
  ],
  Filtre: [
    'Filtru ulei',
    'Filtru aer',
    'Filtru habitaclu (polen)',
    'Filtru combustibil',
    'Filtru de particule (DPF/FAP)'
  ],
  Frânare: [
    'Plăcuțe frână față',
    'Plăcuțe frână spate',
    'Disc de frână față',
    'Disc de frână spate',
    'Saboți frână spate',
    'Furtun de frână'
  ],
  'Aprindere și electrice': [
    'Bujii',
    'Bujii incandescente',
    'Bobină de inducție',
    'Baterie auto',
    'Bec far H4',
    'Bec far H7',
    'Bec far LED',
    'Siguranță auto',
    'Perie / motoraș ștergător'
  ],
  'Curele și transmisie': [
    'Kit distribuție (curea + role)',
    'Curea accesorii (poly-V)',
    'Rolă întinzătoare',
    'Pompă de apă',
    'Lanț de distribuție'
  ],
  Suspensie: [
    'Amortizor față',
    'Amortizor spate',
    'Arc suspensie',
    'Burduf planetară',
    'Rulment roată',
    'Bieletă stabilizator',
    'Bucșă braț suspensie'
  ],
  Ștergătoare: [
    'Lamelă ștergător parbriz',
    'Lamelă ștergător lunetă'
  ],
  Anvelope: [
    'Anvelopă vară',
    'Anvelopă iarnă',
    'Anvelopă all-season'
  ],
  Altele: [
    'Spray curățare frâne',
    'Vaselină / unsoare',
    'Aditiv combustibil',
    'Soluție antigel parbriz',
    'Amboraj (kit ambreiaj)'
  ]
};

export const partsCatalogCategories = Object.keys(partsCatalog);

export const consumablePartNames = Array.from(new Set(Object.values(partsCatalog).flat())).sort((a, b) =>
  a.localeCompare(b)
);
