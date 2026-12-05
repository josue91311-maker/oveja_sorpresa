export interface SeedAttendee {
  legacyId: number;
  nombre: string;
  total: number;
  nombrados: number;
  detalle: string;
  lider: boolean;
  grupo: number; // 0=Rojo, 1=Azul, 2=Amarillo, 3=Verde, 4=Pastores
  esPastor: boolean;
  familiaTag: string;
  esTitularFamilia?: boolean;
}

export const TEAM_METADATA = [
  { id: 0, nombre: 'Equipo Rojo', color: 'Rojo', colorHex: '#dc2626' },
  { id: 1, nombre: 'Equipo Azul', color: 'Azul', colorHex: '#2563eb' },
  { id: 2, nombre: 'Equipo Amarillo', color: 'Amarillo', colorHex: '#d97706' },
  { id: 3, nombre: 'Equipo Verde', color: 'Verde', colorHex: '#16a34a' },
  { id: 4, nombre: 'Pastores', color: 'Pastores', colorHex: '#7c3aed' },
] as const;

export const INITIAL_EVENT_PEOPLE: SeedAttendee[] = [
  { legacyId: 1, nombre: 'Sarita Torres', total: 5, detalle: 'hermana, cuñado (+2 no esp.)', nombrados: 2, lider: true, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 2, nombre: 'Jesús Yaringaño', total: 4, detalle: 'Mamá, Papá (+1 no esp.)', nombrados: 2, lider: true, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 3, nombre: 'Josué Iraula', total: 2, detalle: 'mamá', nombrados: 1, lider: true, grupo: 0, esPastor: false, familiaTag: '' },
  { legacyId: 4, nombre: 'Ruby Gómez', total: 2, detalle: 'mamá', nombrados: 1, lider: true, grupo: 3, esPastor: false, familiaTag: '' },
  { legacyId: 5, nombre: 'Viviana', total: 1, detalle: 'Sola', nombrados: 0, lider: true, grupo: 0, esPastor: false, familiaTag: 'Zavaleta Salas', esTitularFamilia: true },
  { legacyId: 6, nombre: 'Jesus Gutierrez', total: 5, detalle: 'mamá, papá (+2 no esp.)', nombrados: 2, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 7, nombre: 'Dan Men', total: 4, detalle: 'Mamá, Papá, hermano', nombrados: 3, lider: false, grupo: 3, esPastor: false, familiaTag: '' },
  { legacyId: 8, nombre: 'Danilo', total: 4, detalle: 'Mamá, Padre y hermano', nombrados: 3, lider: false, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 9, nombre: 'Jhonny', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 0, esPastor: false, familiaTag: 'Jonny nati' },
  { legacyId: 10, nombre: 'Sofia Padilla', total: 3, detalle: 'mamá, papá (+1 no esp.)', nombrados: 2, lider: false, grupo: 3, esPastor: false, familiaTag: 'Padillla', esTitularFamilia: true },
  { legacyId: 11, nombre: 'Andres', total: 3, detalle: 'mamá, papá', nombrados: 2, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 12, nombre: 'Enrique Esteban Cárdenas', total: 3, detalle: 'mamá, papá', nombrados: 2, lider: false, grupo: 0, esPastor: false, familiaTag: '' },
  { legacyId: 13, nombre: 'Jafeth', total: 3, detalle: 'papá, mamá', nombrados: 2, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 14, nombre: 'Jesús Alberto Alvarado Guillen', total: 3, detalle: 'papá, mamá', nombrados: 2, lider: false, grupo: 1, esPastor: false, familiaTag: 'Alvarados', esTitularFamilia: true },
  { legacyId: 15, nombre: 'Jesús Cocios', total: 3, detalle: 'mamá, tía', nombrados: 2, lider: false, grupo: 3, esPastor: false, familiaTag: '' },
  { legacyId: 16, nombre: 'Job Aguirre', total: 3, detalle: 'papá, mamá', nombrados: 2, lider: false, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 17, nombre: 'Juan Atenaza', total: 3, detalle: 'papá, Mamá', nombrados: 2, lider: false, grupo: 0, esPastor: false, familiaTag: '' },
  { legacyId: 18, nombre: 'Santiago', total: 3, detalle: 'mamá, papá', nombrados: 2, lider: false, grupo: 0, esPastor: false, familiaTag: 'Zavaleta Salas' },
  { legacyId: 19, nombre: 'Yorch Jorge', total: 3, detalle: 'Kelly, Papá', nombrados: 2, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 20, nombre: 'Luis (hijo hmna Lisset)', total: 3, detalle: 'Mamá, Papá', nombrados: 2, lider: false, grupo: 3, esPastor: false, familiaTag: '' },
  { legacyId: 21, nombre: 'Nati', total: 3, detalle: '+2 no esp. (1 + 1)', nombrados: 0, lider: false, grupo: 0, esPastor: false, familiaTag: 'Jonny nati', esTitularFamilia: true },
  { legacyId: 22, nombre: 'Emmanuel', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 3, esPastor: false, familiaTag: 'Espinoza', esTitularFamilia: true },
  { legacyId: 23, nombre: 'Séfora', total: 3, detalle: 'mamá, papá', nombrados: 2, lider: false, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 24, nombre: 'Anilú', total: 3, detalle: 'mamá, papá', nombrados: 2, lider: false, grupo: 0, esPastor: false, familiaTag: '' },
  { legacyId: 25, nombre: 'Akemi', total: 3, detalle: 'mamá, hermana', nombrados: 2, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 26, nombre: 'Sofi Sandoval', total: 3, detalle: 'mamá, papá', nombrados: 2, lider: false, grupo: 3, esPastor: false, familiaTag: '' },
  { legacyId: 27, nombre: 'Yanira', total: 3, detalle: 'Mamá, hermano', nombrados: 2, lider: false, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 28, nombre: 'Betsy', total: 3, detalle: 'Mamá, papá', nombrados: 2, lider: false, grupo: 0, esPastor: false, familiaTag: '' },
  { legacyId: 29, nombre: 'Gaby Urteaga', total: 3, detalle: 'mamá, papá', nombrados: 2, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 30, nombre: 'Jonatan Barbier', total: 2, detalle: 'mamá', nombrados: 1, lider: false, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 31, nombre: 'Xiomara', total: 2, detalle: '+1 acompañante no esp.', nombrados: 0, lider: false, grupo: 3, esPastor: false, familiaTag: '' },
  { legacyId: 32, nombre: 'Sofia Salas', total: 2, detalle: '+1 acompañante no esp.', nombrados: 0, lider: false, grupo: 0, esPastor: false, familiaTag: 'Zavaleta Salas' },
  { legacyId: 33, nombre: 'Luicito', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 0, esPastor: false, familiaTag: '' },
  { legacyId: 34, nombre: 'Govea Sebastián', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 35, nombre: 'Jeremy', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 36, nombre: 'Cris', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 0, esPastor: false, familiaTag: '' },
  { legacyId: 37, nombre: 'Leandro Loyola', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 38, nombre: 'Sebastián Alvarado', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 1, esPastor: false, familiaTag: 'Alvarados' },
  { legacyId: 39, nombre: 'Sebastian Mercado', total: 1, detalle: 'Solo', nombrados: 0, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 40, nombre: 'Alondra', total: 1, detalle: 'con papá', nombrados: 0, lider: false, grupo: 3, esPastor: false, familiaTag: 'Espinoza' },
  { legacyId: 41, nombre: 'Desiré Padilla', total: 1, detalle: 'Sola (asiste: sí)', nombrados: 0, lider: false, grupo: 3, esPastor: false, familiaTag: 'Padillla' },
  { legacyId: 42, nombre: 'Anita', total: 1, detalle: 'Sola', nombrados: 0, lider: false, grupo: 3, esPastor: false, familiaTag: '' },
  { legacyId: 43, nombre: 'Nicol', total: 1, detalle: 'Sola', nombrados: 0, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 44, nombre: 'Valery', total: 1, detalle: 'Sola', nombrados: 0, lider: false, grupo: 1, esPastor: false, familiaTag: '' },
  { legacyId: 45, nombre: 'Nagiely', total: 1, detalle: 'Sola', nombrados: 0, lider: false, grupo: 2, esPastor: false, familiaTag: '' },
  { legacyId: 46, nombre: 'Sarita Cruz', total: 1, detalle: 'Sola', nombrados: 0, lider: false, grupo: 3, esPastor: false, familiaTag: '' },
  { legacyId: 47, nombre: 'Maory', total: 1, detalle: 'Sola (asiste: sí)', nombrados: 0, lider: false, grupo: 0, esPastor: false, familiaTag: 'Zavaleta Salas' },
  { legacyId: 48, nombre: 'Joelito', total: 1, detalle: 'Solo (asiste: sí)', nombrados: 0, lider: false, grupo: 0, esPastor: false, familiaTag: 'Zavaleta Salas' },
];

export const INITIAL_EVENT_PASTORS: SeedAttendee[] = [
  { legacyId: 901, nombre: 'Pr. Gerson', total: 1, nombrados: 0, detalle: 'Solo', lider: false, grupo: 4, esPastor: true, familiaTag: '' },
  { legacyId: 902, nombre: 'Hmna Vicenta', total: 1, nombrados: 0, detalle: 'Sola', lider: false, grupo: 4, esPastor: true, familiaTag: '' },
  { legacyId: 903, nombre: 'Pr. Jefferson Caballero', total: 1, nombrados: 0, detalle: 'Solo', lider: false, grupo: 4, esPastor: true, familiaTag: '' },
  { legacyId: 904, nombre: 'Pr Angelo', total: 4, nombrados: 3, detalle: 'Esposa, Hijas', lider: false, grupo: 4, esPastor: true, familiaTag: '' },
  { legacyId: 905, nombre: 'Pr Jair', total: 2, nombrados: 1, detalle: 'Esposa', lider: false, grupo: 4, esPastor: true, familiaTag: '' },
];

export const INITIAL_NOT_ATTENDING: string[] = [
  'Axel',
  'Carlos',
  'Diego',
  'Fabian',
  'Juan Samuel',
  'Paolo Cornejo Davila',
  'Sergio Uchuya',
  'Ruty',
  'Talita',
  'Marisol',
  'Ruby',
  'Cidny',
];

export const INITIAL_EVENT_PRIZES = [
  { nombre: 'Canasta Navideña Especial', orden: 1 },
  { nombre: 'Panetón + Chocolate', orden: 2 },
  { nombre: 'Premio Sorpresa #1', orden: 3 },
];
