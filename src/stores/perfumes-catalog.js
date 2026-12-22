// Catálogo real de Ámbar Perfumería (revisado el 22 de diciembre de 2026).
// Son perfumes que de verdad se venden y se revenden en Colombia: árabes virales (Lattafa, Armaf, Afnan…),
// diseñador de centro comercial y nicho. Las notas son las publicadas por cada casa.
// Precio = precio de venta sugerido para Ámbar, en pesos. `ref` = precio en línea de Falabella Colombia ese día
// (null si allá no lo vendían). Úsalo para no quedar más caros que las grandes tiendas.
// `ref` solo cuando Falabella vendía el MISMO producto y tamaño (revisado a mano).
// Costo = ESTIMADO de compra a distribuidor (árabes ~68 %, diseñador ~74 %, nicho ~78 % del precio): cámbialo por
// el valor real de la factura al comprar. Fotos: frasco oficial de la casa en public/ambar/p/<clave>.webp, 1200×1200.
// [clave, casa, nombre, concentración, ml, para, línea, etiquetas de aroma/uso, notas, precio, ref, stock]
export const AMBAR_ROWS = [
  // Árabes: lo que más se mueve en Medellín por redes (muy buen margen y piden decants).
  ['khamrah', 'Lattafa', 'Khamrah', 'EDP', 100, 'unisex', 'arabes', ['gourmand', 'oriental', 'noche', 'intenso'], 'Canela, nuez moscada, dátiles, praliné y vainilla', 129900, 129900, 12],
  ['yara', 'Lattafa', 'Yara', 'EDP', 100, 'mujer', 'arabes', ['gourmand', 'floral', 'dia', 'suave'], 'Orquídea, heliotropo, mandarina, vainilla y almizcle', 129900, 129900, 12],
  ['asad', 'Lattafa', 'Asad', 'EDP', 100, 'hombre', 'arabes', ['oriental', 'amaderado', 'noche', 'intenso'], 'Pimienta negra, piña, tabaco, café, vainilla y ámbar', 129900, 129900, 10],
  ['fakhar-black', 'Lattafa', 'Fakhar Black', 'EDP', 100, 'hombre', 'arabes', ['fresco', 'amaderado', 'dia'], 'Manzana, jengibre, bergamota, lavanda y haba tonka', 174900, 189990, 6],
  ['oud-for-glory', 'Lattafa', 'Bade\'e Al Oud · Oud for Glory', 'EDP', 100, 'unisex', 'arabes', ['oriental', 'amaderado', 'noche', 'intenso'], 'Azafrán, nuez moscada, lavanda, oud y pachulí', 159900, 169990, 6],
  ['eclaire', 'Lattafa', 'Eclaire', 'EDP', 100, 'mujer', 'arabes', ['gourmand', 'dia', 'noche'], 'Caramelo, leche, miel, flores blancas y vainilla', 169900, null, 6],
  ['qaed-al-fursan', 'Lattafa', 'Qaed Al Fursan', 'EDP', 90, 'unisex', 'arabes', ['fresco', 'citrico', 'dia'], 'Piña, azafrán, jazmín, oud y musgo', 119900, null, 8],
  ['cdn-intense', 'Armaf', 'Club de Nuit Intense Man', 'EDT', 105, 'hombre', 'arabes', ['citrico', 'amaderado', 'dia', 'noche', 'intenso'], 'Limón, piña, grosella negra, abedul ahumado y almizcle', 169900, 299925, 10],
  ['cdn-untold', 'Armaf', 'Club de Nuit Untold', 'EDP', 105, 'unisex', 'arabes', ['oriental', 'amaderado', 'noche'], 'Azafrán, jazmín, ámbar gris, cedro y resinas', 239900, 374250, 5],
  ['odyssey-mandarin', 'Armaf', 'Odyssey Mandarin Sky', 'EDP', 100, 'hombre', 'arabes', ['citrico', 'gourmand', 'dia'], 'Mandarina, naranja amarga, caramelo, haba tonka y ámbar', 219900, 299925, 5],
  ['9pm', 'Afnan', '9PM', 'EDP', 100, 'hombre', 'arabes', ['gourmand', 'oriental', 'noche', 'intenso'], 'Manzana, canela, lavanda, vainilla y haba tonka', 159900, null, 8],
  ['hawas', 'Rasasi', 'Hawas for Him', 'EDP', 100, 'hombre', 'arabes', ['fresco', 'citrico', 'dia'], 'Manzana, bergamota, notas acuáticas, cardamomo y ámbar gris', 249900, 299250, 5],
  ['amber-oud-gold', 'Al Haramain', 'Amber Oud Gold Edition', 'EDP', 120, 'unisex', 'arabes', ['gourmand', 'oriental', 'dia', 'noche'], 'Bergamota, melón, piña, ámbar y vainilla', 339900, null, 3],
  ['liquid-brun', 'French Avenue', 'Liquid Brun', 'EDP', 100, 'hombre', 'arabes', ['gourmand', 'oriental', 'noche', 'intenso'], 'Canela, cardamomo, bergamota, praliné y vainilla bourbon', 189900, null, 5],
  // Diseñador hombre.
  ['sauvage', 'Dior', 'Sauvage', 'EDT', 100, 'hombre', 'disenador', ['fresco', 'citrico', 'dia', 'intenso'], 'Bergamota de Calabria, pimienta, ambroxan y cedro', 649000, 699000, 3],
  ['bleu-chanel', 'Chanel', 'Bleu de Chanel', 'EDP', 100, 'hombre', 'disenador', ['amaderado', 'citrico', 'dia', 'noche'], 'Pomelo, incienso, jengibre, sándalo y cedro', 669000, null, 2],
  ['le-male-elixir', 'Jean Paul Gaultier', 'Le Male Elixir', 'Parfum', 125, 'hombre', 'disenador', ['gourmand', 'oriental', 'noche', 'intenso'], 'Lavanda, menta, vainilla, miel, haba tonka y tabaco', 589000, 624000, 3],
  ['born-in-roma-uomo', 'Valentino', 'Uomo Born in Roma', 'EDT', 100, 'hombre', 'disenador', ['amaderado', 'fresco', 'noche'], 'Sal mineral, jengibre, salvia y vetiver ahumado', 559000, null, 2],
  ['eros', 'Versace', 'Eros', 'EDT', 100, 'hombre', 'disenador', ['fresco', 'gourmand', 'noche'], 'Menta, manzana verde, haba tonka, vainilla y cedro', 529000, 579900, 3],
  ['one-million', 'Rabanne', '1 Million', 'EDT', 100, 'hombre', 'disenador', ['oriental', 'gourmand', 'noche', 'intenso'], 'Mandarina, canela, rosa, cuero y ámbar', 449000, null, 3],
  ['invictus', 'Rabanne', 'Invictus', 'EDT', 100, 'hombre', 'disenador', ['fresco', 'citrico', 'dia'], 'Pomelo, notas marinas, laurel, guayaco y ámbar gris', 499000, 550500, 3],
  ['212-vip-men', 'Carolina Herrera', '212 VIP Men', 'EDT', 100, 'hombre', 'disenador', ['fresco', 'oriental', 'noche'], 'Lima, menta, vodka, jengibre, cuero y ámbar', 469000, null, 3],
  ['adg-profondo', 'Giorgio Armani', 'Acqua di Giò Profondo', 'EDP', 125, 'hombre', 'disenador', ['fresco', 'citrico', 'dia'], 'Notas marinas, bergamota, romero, ciprés y pachulí', 659000, null, 2],
  ['most-wanted', 'Azzaro', 'The Most Wanted Intense', 'EDT Intense', 100, 'hombre', 'disenador', ['oriental', 'gourmand', 'noche', 'intenso'], 'Cardamomo, toffee, madera ambarada y vainilla', 459000, null, 2],
  ['y-edp', 'Yves Saint Laurent', 'Y', 'EDP', 100, 'hombre', 'disenador', ['fresco', 'amaderado', 'dia'], 'Manzana, jengibre, salvia, ámbar gris y cedro', 729000, null, 2],
  ['swy-intensely', 'Emporio Armani', 'Stronger With You Intensely', 'EDP', 100, 'hombre', 'disenador', ['gourmand', 'oriental', 'noche', 'intenso'], 'Pimienta rosa, castaña confitada, canela, vainilla y haba tonka', 619000, null, 2],
  // Diseñador mujer.
  ['good-girl', 'Carolina Herrera', 'Good Girl', 'EDP', 80, 'mujer', 'disenador', ['floral', 'gourmand', 'noche', 'intenso'], 'Almendra, café, jazmín sambac, cacao y haba tonka', 609000, 658500, 3],
  ['la-vie-est-belle', 'Lancôme', 'La Vie est Belle', 'EDP', 100, 'mujer', 'disenador', ['gourmand', 'floral', 'dia', 'noche'], 'Iris, pera, praliné, pachulí y vainilla', 829000, 899900, 2],
  ['libre', 'Yves Saint Laurent', 'Libre', 'EDP', 90, 'mujer', 'disenador', ['floral', 'oriental', 'noche'], 'Lavanda, mandarina, azahar, vainilla de Madagascar y almizcle', 719000, 775900, 2],
  ['cloud', 'Ariana Grande', 'Cloud', 'EDP', 100, 'mujer', 'disenador', ['gourmand', 'dia', 'suave'], 'Lavanda, pera, coco batido, praliné y almizcle', 269000, 299900, 5],
  ['born-in-roma-donna', 'Valentino', 'Donna Born in Roma', 'EDP', 100, 'mujer', 'disenador', ['floral', 'gourmand', 'noche'], 'Grosella negra, jazmín, vainilla bourbon y cachemira', 689000, null, 2],
  ['jadore', 'Dior', 'J\'adore', 'EDP', 100, 'mujer', 'disenador', ['floral', 'dia', 'suave'], 'Ylang-ylang, rosa damascena, jazmín y magnolia', 849000, null, 2],
  ['212-vip-rose', 'Carolina Herrera', '212 VIP Rosé', 'EDP', 80, 'mujer', 'disenador', ['floral', 'fresco', 'noche'], 'Pimienta rosa, champaña rosada, flor de durazno y almizcle', 509000, 553000, 3],
  ['bombshell', 'Victoria\'s Secret', 'Bombshell', 'EDP', 100, 'mujer', 'disenador', ['floral', 'fresco', 'dia', 'suave'], 'Maracuyá, peonía, fresa y orquídea vainilla', 449000, null, 4],
  ['light-blue', 'Dolce&Gabbana', 'Light Blue', 'EDT', 100, 'mujer', 'disenador', ['citrico', 'fresco', 'dia', 'suave'], 'Limón siciliano, manzana Granny Smith, bambú y cedro', 489000, null, 3],
  ['coco-mademoiselle', 'Chanel', 'Coco Mademoiselle', 'EDP', 100, 'mujer', 'disenador', ['floral', 'citrico', 'dia'], 'Naranja, rosa, jazmín, pachulí y vetiver', 1190000, null, 1],
  ['burberry-her', 'Burberry', 'Her', 'EDP', 100, 'mujer', 'disenador', ['gourmand', 'floral', 'dia'], 'Fresa, frambuesa, mora, violeta y almizcle', 689000, null, 2],
  ['gorgeous-gardenia', 'Gucci', 'Flora Gorgeous Gardenia', 'EDP', 100, 'mujer', 'disenador', ['floral', 'dia', 'suave'], 'Pera, gardenia, jazmín y azúcar morena', 619000, 669900, 2],
  // Nicho: poco stock, se vende mucho en decant.
  ['aventus', 'Creed', 'Aventus', 'EDP', 100, 'hombre', 'nicho', ['citrico', 'amaderado', 'dia', 'intenso'], 'Piña, grosella negra, abedul, almizcle y musgo de roble', 2249000, 2434900, 1],
  ['layton', 'Parfums de Marly', 'Layton', 'EDP', 125, 'hombre', 'nicho', ['oriental', 'gourmand', 'noche', 'intenso'], 'Manzana, lavanda, geranio, vainilla y cardamomo', 1290000, null, 1],
  ['br540', 'Maison Francis Kurkdjian', 'Baccarat Rouge 540', 'EDP', 70, 'unisex', 'nicho', ['oriental', 'amaderado', 'noche', 'intenso'], 'Jazmín, azafrán, ámbar gris y cedro', 1590000, null, 1],
  ['erba-pura', 'Xerjoff', 'Erba Pura', 'EDP', 100, 'unisex', 'nicho', ['citrico', 'gourmand', 'dia', 'intenso'], 'Naranja de Sicilia, frutas tropicales, almizcle blanco y vainilla', 1190000, null, 1],
  ['vanilla-28', 'Kayali', 'Vanilla 28', 'EDP', 100, 'mujer', 'nicho', ['gourmand', 'oriental', 'noche'], 'Vainilla, azúcar morena, ámbar y haba tonka', 649000, null, 2],
  ['ombre-leather', 'Tom Ford', 'Ombré Leather', 'EDP', 100, 'unisex', 'nicho', ['amaderado', 'oriental', 'noche', 'intenso'], 'Cuero, cardamomo, jazmín sambac, pachulí y ámbar', 1090000, null, 1],
];
