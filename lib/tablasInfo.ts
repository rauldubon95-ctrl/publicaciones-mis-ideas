// Inventario de las tablas de la base de datos: qué guarda cada una, de qué área
// es y si contiene datos personales. Lo muestra /admin/configuracion junto con el
// tamaño real, y sirve de mapa para el mantenimiento (docs/modelo-de-datos.md).
//
// Si agregas un modelo a prisma/schema.prisma, añádelo aquí: la pantalla marca
// «sin describir» cualquier tabla que exista en la base y no esté en esta lista.

export interface InfoTabla {
  area: string;
  /** Qué guarda, en una frase y en lenguaje llano. */
  descripcion: string;
  /** true = puede contener datos de personas (correos, nombres, huellas de IP). */
  personales?: boolean;
}

export const AREAS = [
  "Textos y series",
  "Lectores",
  "Libros, recursos y tableros",
  "Cómics",
  "Ventas y donaciones",
  "Servicios y cotizaciones",
  "Boletín",
  "Seguridad y sistema",
] as const;

export const TABLAS: Record<string, InfoTabla> = {
  // ── Textos y series ──
  Publicacion: { area: "Textos y series", descripcion: "Tus artículos y capítulos: título, texto, resumen y precio si son de pago." },
  Serie: { area: "Textos y series", descripcion: "Series de lectura (libros por capítulos). Un texto pertenece a una serie o a ninguna. Puede llevar el enlace al libro completo en Amazon." },
  Categoria: { area: "Textos y series", descripcion: "Categorías para clasificar los textos." },
  Etiqueta: { area: "Textos y series", descripcion: "Etiquetas (palabras clave) de los textos." },
  PublicacionEtiqueta: { area: "Textos y series", descripcion: "Une cada texto con sus etiquetas." },
  Novedad: { area: "Textos y series", descripcion: "Anuncios del panel lateral de la portada (artículos externos, conferencias)." },

  // ── Lectores ──
  Comentario: { area: "Lectores", descripcion: "Comentarios públicos en los textos, con moderación. Solo guardan el nombre que la persona escribe.", personales: true },
  Reaccion: { area: "Lectores", descripcion: "Reacciones a los textos, con un identificador aleatorio del navegador (no dice quién es)." },
  VistaPublicacion: { area: "Lectores", descripcion: "Visitas a textos: país, tipo de dispositivo, si hubo señales de una persona y una huella de IP que se borra a los 2 días.", personales: true },
  VistaRecurso: { area: "Lectores", descripcion: "Visitas a recursos: país, dispositivo y huella de IP temporal.", personales: true },
  VistaComic: { area: "Lectores", descripcion: "Visitas a cómics: país, dispositivo y huella de IP temporal.", personales: true },
  DescargaPdf: { area: "Lectores", descripcion: "Descargas del PDF de un texto: país y si se pidió desde un enlace del sitio." },

  // ── Libros, recursos y tableros ──
  Libro: { area: "Libros, recursos y tableros", descripcion: "Tus libros en PDF a la venta o gratis." },
  DescargaLibro: { area: "Libros, recursos y tableros", descripcion: "Cada descarga de un libro: país, tipo de dispositivo y si se pidió desde un enlace del sitio." },
  DescargaRecurso: { area: "Libros, recursos y tableros", descripcion: "Cada descarga de un recurso: país y si se pidió desde un enlace del sitio." },
  DescargaTablero: { area: "Libros, recursos y tableros", descripcion: "Cada descarga de un Excel: país y si se pidió desde un enlace del sitio." },
  RecursoHtml: { area: "Libros, recursos y tableros", descripcion: "Recursos interactivos (HTML) gratuitos o de pago." },
  Tablero: { area: "Libros, recursos y tableros", descripcion: "Tableros y plantillas de Excel, gratuitos o de pago." },

  // ── Cómics ──
  Comic: { area: "Cómics", descripcion: "Tiras, historietas e infografías, con su fecha de publicación." },
  PaginaComic: { area: "Cómics", descripcion: "Las páginas (imágenes) de cada cómic, en orden." },

  // ── Ventas y donaciones ──
  PedidoContenido: { area: "Ventas y donaciones", descripcion: "Compras de artículos de pago, con el correo del comprador y su enlace de acceso.", personales: true },
  PedidoLibro: { area: "Ventas y donaciones", descripcion: "Compras de libros, con el correo del comprador, vigencia y descargas usadas.", personales: true },
  PedidoRecurso: { area: "Ventas y donaciones", descripcion: "Compras de recursos, con el correo del comprador.", personales: true },
  PedidoDashboard: { area: "Ventas y donaciones", descripcion: "Compras de tableros, con el correo del comprador.", personales: true },
  Donacion: { area: "Ventas y donaciones", descripcion: "Donaciones (monto y, si la persona lo da, nombre y correo).", personales: true },
  WebhookEventoProcesado: { area: "Ventas y donaciones", descripcion: "Avisos automáticos de PayPal y de Resend ya procesados, para no aplicar dos veces el mismo pago ni repetir un aviso." },

  // ── Servicios y cotizaciones ──
  Servicio: { area: "Servicios y cotizaciones", descripcion: "Los servicios de consultoría que ofreces." },
  SolicitudCotizacion: { area: "Servicios y cotizaciones", descripcion: "Solicitudes de cotización: nombre, correo, organización y lo que piden.", personales: true },
  RespuestaCotizacion: { area: "Servicios y cotizaciones", descripcion: "Tus respuestas por correo a cada cotización.", personales: true },

  // ── Boletín ──
  Subscription: { area: "Boletín", descripcion: "Lista de suscriptores: correo, nombre opcional y estado (pendiente, activo o dado de baja).", personales: true },
  EmailEnvio: { area: "Boletín", descripcion: "Registro de cada aviso enviado (de un texto o de una serie): cuántos salieron y cuántos fallaron (no guarda a quién)." },

  // ── Seguridad y sistema ──
  SesionAdmin: { area: "Seguridad y sistema", descripcion: "Tus sesiones en el panel. Las vencidas se borran a los 7 días." },
  EventoSeguridad: { area: "Seguridad y sistema", descripcion: "Intentos de abuso detectados (con huella de IP). Se borran a los 30 días.", personales: true },
  RateLimitDb: { area: "Seguridad y sistema", descripcion: "Contadores que frenan el exceso de intentos. Se vacían solos en pocas horas.", personales: true },
};
