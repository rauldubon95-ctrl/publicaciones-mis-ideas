// Pruebas del cobro, del acceso y del respaldo. Corren con:  npm run build && npm test
// Usan una base local que se crea y se borra sola, y PayPal, Resend y el almacén de mentira (entorno.ts).

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import JSZip from "jszip";
import { Prisma, type PrismaClient } from "@prisma/client";
import { LIMITE_DESCARGAS, VENTANA_ACCESO_DIAS } from "@/lib/accesoComun";
import { correoDeVariable, estadoConfiguracion, variablesSinUso } from "@/lib/configEstado";
import { htmlNuevaPublicacion, htmlNuevaSerie } from "@/lib/resend";
import { restaurar } from "@/scripts/restaurar-respaldo";
import {
  apagar, arrancar, borrarBase, CLAVE_ADMIN, CLAVE_ASISTENTE, CLAVE_AVISOS_CORREO, crearBase, destino, esperar, FIRMA_BUENA, registroDelSitio, servicios,
  visitante, type Visitante,
} from "./entorno";

const DIA = 24 * 60 * 60 * 1000;
const SECRETO = "FRASE-QUE-SOLO-LEE-QUIEN-PAGA";
const PDF = Buffer.from("%PDF-1.4 libro de prueba");
const XLSX = Buffer.from("PK excel de prueba");
let db: PrismaClient;

before(async () => {
  db = await arrancar("pruebas_sitio");
  servicios.archivos = {
    libros: { "pdfs/pago.pdf": PDF, "pdfs/gratis.pdf": PDF, "portadas/uno.jpg": Buffer.from("imagen") },
    datos: { "pago.xlsx": XLSX },
    comics: { "tira/1.png": Buffer.from("página uno"), "tira/2.png": Buffer.from("página dos") },
  };
  await db.publicacion.create({
    data: {
      id: "art-pago", slug: "articulo-de-pago", titulo: "Artículo de pago", resumen: "Resumen", publicado: true,
      publicadoAt: new Date(), esPremium: true, precioCentavos: 300,
      contenido: `${"Texto de muestra. ".repeat(80)}\n\n${SECRETO}`,
    },
  });
  await db.publicacion.create({
    data: {
      id: "art-libre", slug: "articulo-libre", titulo: "Artículo libre", resumen: "Resumen", publicado: true,
      publicadoAt: new Date(), contenido: "Texto abierto para todo el mundo.",
    },
  });
  await db.libro.create({
    data: { id: "lib-pago", slug: "libro-de-pago", titulo: "Libro de pago", descripcion: "d", precioCentavos: 500, urlPdf: "pdfs/pago.pdf", publicado: true },
  });
  await db.libro.create({
    data: { id: "lib-gratis", slug: "libro-gratis", titulo: "Libro gratis", descripcion: "d", precioCentavos: 0, urlPdf: "pdfs/gratis.pdf", publicado: true },
  });
  await db.recursoHtml.create({
    data: { id: "rec-pago", slug: "recurso-de-pago", titulo: "Recurso de pago", descripcion: "d", contenido: `<p>${SECRETO}</p>`, publicado: true, esPremium: true, precioCentavos: 700 },
  });
  await db.tablero.create({
    data: { id: "tab-pago", slug: "tablero-de-pago", titulo: "Tablero de pago", archivoUrl: "pago.xlsx", archivoNombre: "pago.xlsx", preview: `{"nota":"${SECRETO}"}`, publicado: true, esPremium: true, precioCentavos: 900 },
  });
});
after(async () => {
  if (db) await apagar(db, "pruebas_sitio");
});
beforeEach(() => {
  servicios.ordenes.length = servicios.capturas.length = servicios.correos.length = servicios.preguntas.length = 0;
  servicios.paypalCaido = servicios.resendCaido = false;
  servicios.estadoCaptura = "COMPLETED";
  servicios.cobro = {};
  servicios.archivoIlegible = "";
});

// ── Los cuatro productos comparten las mismas reglas de cobro ──
interface Pedido { id: string; estado: string; paypalOrderId: string | null; montoCentavos: number; tokenAcceso: string; expiraAccesoAt: Date | null }
interface Pedidos {
  findUniqueOrThrow(a: { where: { id: string } }): Promise<Pedido>;
  update(a: { where: { id: string }; data: Record<string, unknown> }): Promise<Pedido>;
  create(a: { data: Record<string, unknown> }): Promise<Pedido>;
}
const PRODUCTOS = [
  { nombre: "artículo", id: "art-pago", campo: "publicacionId", centavos: 300, comprar: "/api/comprar", exito: "/comprar/exito", prefijo: "contenido:", leer: "/leer/", ficha: "/publicaciones/articulo-de-pago", pedidos: () => db.pedidoContenido as unknown as Pedidos },
  { nombre: "libro", id: "lib-pago", campo: "libroId", centavos: 500, comprar: "/api/libros/comprar", exito: "/libros/comprar/exito", prefijo: "libro:", leer: "/leer/libro/", ficha: "/libros/libro-de-pago", pedidos: () => db.pedidoLibro as unknown as Pedidos },
  { nombre: "recurso", id: "rec-pago", campo: "recursoId", centavos: 700, comprar: "/api/recursos/comprar", exito: "/recursos/comprar/exito", prefijo: "recurso:", leer: "/leer/recurso/", ficha: "/recursos/recurso-de-pago", pedidos: () => db.pedidoRecurso as unknown as Pedidos },
  { nombre: "tablero", id: "tab-pago", campo: "tableroId", centavos: 900, comprar: "/api/dashboard/comprar", exito: "/dashboard/comprar/exito", prefijo: "dashboard:", leer: "/leer/dashboard/", ficha: "/dashboard/tablero-de-pago", pedidos: () => db.pedidoDashboard as unknown as Pedidos },
] as const;
type Producto = (typeof PRODUCTOS)[number];
const producto = (nombre: Producto["nombre"]) => PRODUCTOS.find((p) => p.nombre === nombre) as Producto;

let serie = 0;
const correoNuevo = () => `comprador${++serie}@ejemplo.org`;

/** Compra como lo hace el formulario y devuelve el pedido pendiente con su orden de PayPal. */
async function comprar(p: Producto, extra: Record<string, unknown> = {}) {
  const email = correoNuevo();
  const quien = visitante();
  const r = await quien.pedir(p.comprar, { json: { [p.campo]: p.id, email, nombre: "Compradora", ...extra } });
  assert.equal(r.status, 200, await r.clone().text());
  const orden = servicios.ordenes.at(-1)!;
  const customId = orden.purchase_units[0].custom_id!;
  assert.ok(customId.startsWith(p.prefijo), customId);
  const pedido = await p.pedidos().findUniqueOrThrow({ where: { id: customId.slice(p.prefijo.length) } });
  return { quien, email, orden, customId, pedido, url: ((await r.json()) as { url: string }).url };
}

/** Sin `monto`, el aviso trae lo que cuesta el producto de ese `custom_id`. */
function avisoPayPal(
  tipo: string,
  customId: string,
  { firma = FIRMA_BUENA, id = `EV-${++serie}`, orden = "", monto = "", devuelto = "", moneda = "USD" } = {},
) {
  const centavos = PRODUCTOS.find((p) => customId.startsWith(p.prefijo))?.centavos ?? 500;
  return visitante().pedir("/api/donaciones/webhook", {
    json: {
      id, event_type: `PAYMENT.CAPTURE.${tipo}`,
      resource: {
        ...(customId && { custom_id: customId }),
        amount: { value: monto || (centavos / 100).toFixed(2), currency_code: moneda },
        ...(orden && { supplementary_data: { related_ids: { order_id: orden } } }),
        ...(devuelto && { seller_payable_breakdown: { total_refunded_amount: { value: devuelto, currency_code: moneda } } }),
      },
    },
    headers: {
      "paypal-transmission-id": "t", "paypal-transmission-time": "t", "paypal-cert-url": "c", "paypal-auth-algo": "a",
      "paypal-transmission-sig": firma,
    },
  });
}

/** Crea un pedido ya pagado y abre su enlace, como quien llega desde el correo. */
async function conCompra(p: Producto, datos: Record<string, unknown> = {}) {
  const pedido = await p.pedidos().create({
    data: { [p.campo]: p.id, emailComprador: correoNuevo(), montoCentavos: p.centavos, estado: "COMPLETADO", expiraAccesoAt: new Date(Date.now() + DIA), ...datos },
  });
  const quien = visitante();
  const entrada = await quien.pedir(p.leer + pedido.tokenAcceso);
  return { pedido, quien, entrada };
}
const estadoDe = async (p: Producto, id: string) => (await p.pedidos().findUniqueOrThrow({ where: { id } })).estado;
const correosPara = (email: string) => servicios.correos.filter((c) => [c.to].flat().includes(email));

const TABLA_PEDIDO: Record<string, string> = { artículo: "PedidoContenido", libro: "PedidoLibro", recurso: "PedidoRecurso", tablero: "PedidoDashboard" };

for (const p of PRODUCTOS) {
  describe(`Cobro: ${p.nombre}`, () => {
    test("cobra el precio de la base aunque el navegador mande otro", async () => {
      const { orden, pedido, url } = await comprar(p, { precioCentavos: 1, montoCentavos: 1, precio: 0.01 });
      assert.deepEqual(orden.purchase_units[0].amount, { currency_code: "USD", value: (p.centavos / 100).toFixed(2) });
      assert.equal(pedido.montoCentavos, p.centavos);
      assert.equal(pedido.estado, "PENDIENTE");
      assert.match(url, /^https:\/\/www\.sandbox\.paypal\.com\//);
      assert.ok(orden.payment_source.paypal.experience_context.return_url.includes(`${p.exito}?pedido_id=${pedido.id}`));
    });

    test("si PayPal no responde, avisa y cancela el pedido", async () => {
      servicios.paypalCaido = true;
      const email = correoNuevo();
      const r = await visitante().pedir(p.comprar, { json: { [p.campo]: p.id, email } });
      assert.equal(r.status, 502);
      const [fila] = await db.$queryRawUnsafe<{ estado: string }[]>(
        `SELECT estado FROM "${TABLA_PEDIDO[p.nombre]}" WHERE "emailComprador" = $1`, email,
      );
      assert.equal(fila.estado, "CANCELADO");
    });

    test("un aviso con firma falsa no completa la compra", async () => {
      const { customId, pedido, email } = await comprar(p);
      assert.equal((await avisoPayPal("COMPLETED", customId, { firma: "falsa" })).status, 401);
      assert.equal((await p.pedidos().findUniqueOrThrow({ where: { id: pedido.id } })).estado, "PENDIENTE");
      assert.equal(correosPara(email).length, 0);
    });

    test("un aviso legítimo completa la compra, una sola vez, y envía un solo enlace", async () => {
      const { customId, pedido, email } = await comprar(p);
      const id = `EV-${++serie}`;
      assert.equal((await avisoPayPal("COMPLETED", customId, { id })).status, 200);
      const pagado = await p.pedidos().findUniqueOrThrow({ where: { id: pedido.id } });
      assert.equal(pagado.estado, "COMPLETADO");
      const dias = (pagado.expiraAccesoAt!.getTime() - Date.now()) / DIA;
      assert.ok(Math.abs(dias - VENTANA_ACCESO_DIAS) < 0.01, `vence en ${dias} días`);

      const repetido = await avisoPayPal("COMPLETED", customId, { id });
      assert.equal(((await repetido.json()) as { duplicado?: boolean }).duplicado, true);
      await avisoPayPal("COMPLETED", customId); // otro aviso del mismo pago
      const correos = correosPara(email);
      assert.equal(correos.length, 1);
      assert.ok(correos[0].html?.includes(p.leer + pedido.tokenAcceso));
    });

    test("al volver de PayPal se confirma la compra y el aviso posterior no la duplica", async () => {
      const { customId, pedido, email, quien } = await comprar(p);
      const pagina = await quien.pedir(`${p.exito}?pedido_id=${pedido.id}&token=${pedido.paypalOrderId}`);
      assert.ok((await pagina.text()).includes(p.leer + pedido.tokenAcceso));
      assert.deepEqual(servicios.capturas, [pedido.paypalOrderId]);
      assert.equal((await p.pedidos().findUniqueOrThrow({ where: { id: pedido.id } })).estado, "COMPLETADO");
      await avisoPayPal("COMPLETED", customId);
      assert.equal(correosPara(email).length, 1);
    });

    test("si el pago no se completó, volver de PayPal no da acceso", async () => {
      servicios.estadoCaptura = "PENDING";
      const { pedido, email, quien } = await comprar(p);
      const html = await (await quien.pedir(`${p.exito}?pedido_id=${pedido.id}&token=${pedido.paypalOrderId}`)).text();
      assert.ok(!html.includes(pedido.tokenAcceso));
      assert.equal((await p.pedidos().findUniqueOrThrow({ where: { id: pedido.id } })).estado, "PENDIENTE");
      assert.equal(correosPara(email).length, 0);
      assert.match(destino(await quien.pedir(p.leer + pedido.tokenAcceso)), /acceso=invalido/);
    });

    test("orden completada con el dinero aún en revisión: no da acceso hasta que PayPal avisa que se cobró", async () => {
      servicios.cobro = { status: "PENDING" };
      const { customId, pedido, email, quien } = await comprar(p);
      const html = await (await quien.pedir(`${p.exito}?pedido_id=${pedido.id}&token=${pedido.paypalOrderId}`)).text();
      assert.ok(!html.includes(pedido.tokenAcceso));
      assert.equal(await estadoDe(p, pedido.id), "PENDIENTE");
      assert.equal(correosPara(email).length, 0);
      await avisoPayPal("COMPLETED", customId, { orden: pedido.paypalOrderId! });
      assert.equal(await estadoDe(p, pedido.id), "COMPLETADO");
      assert.equal(correosPara(email).length, 1);
    });

    test("un cobro menor, en otra moneda o de otra orden no completa la compra", async () => {
      const { customId, pedido, email, quien } = await comprar(p);
      for (const raro of [{ monto: "0.01" }, { moneda: "MXN" }, { orden: "ORDEN-DE-OTRO-SITIO" }]) {
        assert.equal((await avisoPayPal("COMPLETED", customId, raro)).status, 200, "recibido: reenviarlo no lo arregla");
        assert.equal(await estadoDe(p, pedido.id), "PENDIENTE", JSON.stringify(raro));
      }
      for (const cobro of [{ value: "0.01" }, { currency_code: "MXN" }]) {
        servicios.cobro = cobro;
        await quien.pedir(`${p.exito}?pedido_id=${pedido.id}&token=${pedido.paypalOrderId}`);
        assert.equal(await estadoDe(p, pedido.id), "PENDIENTE", JSON.stringify(cobro));
      }
      assert.equal(correosPara(email).length, 0);
    });

    test("un contracargo cierra el acceso, igual que un reembolso", async () => {
      const { pedido } = await conCompra(p);
      await avisoPayPal("REVERSED", p.prefijo + pedido.id);
      assert.equal(await estadoDe(p, pedido.id), "CANCELADO");
      assert.match(destino(await visitante().pedir(p.leer + pedido.tokenAcceso)), /acceso=invalido/);
    });

    test("una tarjeta rechazada que se reintenta con éxito da acceso, llegue en el orden que llegue el aviso", async () => {
      const uno = await comprar(p);
      await avisoPayPal("DECLINED", uno.customId);
      assert.equal(await estadoDe(p, uno.pedido.id), "FALLIDO");
      await avisoPayPal("COMPLETED", uno.customId);
      assert.equal(await estadoDe(p, uno.pedido.id), "COMPLETADO");
      await avisoPayPal("DECLINED", uno.customId); // el del primer intento, atrasado
      assert.equal(await estadoDe(p, uno.pedido.id), "COMPLETADO");
      assert.equal(correosPara(uno.email).length, 1);
    });

    test("la orden de otro pedido no confirma este ni muestra su enlace", async () => {
      const { pedido, email, quien } = await comprar(p);
      const otro = await comprar(p);
      const entrar = async () => (await quien.pedir(`${p.exito}?pedido_id=${pedido.id}&token=${otro.pedido.paypalOrderId}`)).text();
      assert.ok(!(await entrar()).includes(pedido.tokenAcceso));
      assert.deepEqual(servicios.capturas, [], "ni siquiera se cobra la otra orden");
      assert.equal((await p.pedidos().findUniqueOrThrow({ where: { id: pedido.id } })).estado, "PENDIENTE");
      assert.equal(correosPara(email).length, 0);
      await avisoPayPal("COMPLETED", p.prefijo + pedido.id);
      assert.ok(!(await entrar()).includes(pedido.tokenAcceso), "tampoco cuando el pedido ya está pagado");
    });

    // Falla real de la base, con un disparador: en el pedido (antes de aplicar) o en el registro del aviso (después).
    for (const donde of ["el pedido", "el registro del aviso"]) {
      test(`si la base falla al escribir ${donde}, el aviso se reintenta y la compra se completa una sola vez`, async () => {
        const { customId, pedido, email } = await comprar(p);
        const id = `EV-${++serie}`;
        const tabla = donde === "el pedido" ? TABLA_PEDIDO[p.nombre] : "WebhookEventoProcesado";
        await db.$executeRawUnsafe(`CREATE FUNCTION falla() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'base caída (prueba)'; END $$`);
        await db.$executeRawUnsafe(`CREATE TRIGGER falla BEFORE INSERT OR UPDATE ON "${tabla}" FOR EACH ROW EXECUTE FUNCTION falla()`);
        try {
          assert.equal((await avisoPayPal("COMPLETED", customId, { id })).status, 500, "así PayPal lo vuelve a enviar");
        } finally {
          await db.$executeRawUnsafe(`DROP FUNCTION falla() CASCADE`);
        }
        assert.equal(await db.webhookEventoProcesado.count({ where: { eventId: id } }), 0);

        const reintento = await avisoPayPal("COMPLETED", customId, { id });
        assert.equal(reintento.status, 200);
        assert.equal(((await reintento.json()) as { duplicado?: boolean }).duplicado, undefined);
        assert.equal((await p.pedidos().findUniqueOrThrow({ where: { id: pedido.id } })).estado, "COMPLETADO");
        assert.equal(await db.webhookEventoProcesado.count({ where: { eventId: id } }), 1);
        assert.equal(correosPara(email).length, 1);
      });
    }

    test("el mismo aviso entregado varias veces a la vez envía un solo enlace", async () => {
      const { customId, email } = await comprar(p);
      const id = `EV-${++serie}`;
      const r = await Promise.all(Array.from({ length: 5 }, () => avisoPayPal("COMPLETED", customId, { id })));
      assert.deepEqual(r.map((x) => x.status), [200, 200, 200, 200, 200]);
      assert.equal(correosPara(email).length, 1);
    });

    test("un aviso de compra que llega tarde no reabre un reembolso", async () => {
      const { customId, pedido } = await comprar(p);
      await avisoPayPal("COMPLETED", customId);
      await avisoPayPal("REFUNDED", customId);
      await avisoPayPal("COMPLETED", customId);
      assert.equal((await p.pedidos().findUniqueOrThrow({ where: { id: pedido.id } })).estado, "CANCELADO");
    });

    test("un reembolso cierra el acceso", async () => {
      const { pedido, entrada } = await conCompra(p);
      assert.equal(destino(entrada), p.ficha);
      await avisoPayPal("REFUNDED", p.prefijo + pedido.id);
      assert.match(destino(await visitante().pedir(p.leer + pedido.tokenAcceso)), /acceso=invalido/);
    });

    test("un reembolso parcial conserva el acceso; cuando lo devuelto llega al precio, se cierra", async () => {
      const { pedido } = await conCompra(p);
      const aviso = (monto: string, devuelto = "") => avisoPayPal("REFUNDED", p.prefijo + pedido.id, { monto, devuelto });
      const precio = (p.centavos / 100).toFixed(2);
      await aviso("1.00", "1.00");
      await aviso("1.00"); // sin el total, cuenta lo que dice el propio aviso
      assert.equal(await estadoDe(p, pedido.id), "COMPLETADO");
      assert.equal(destino(await visitante().pedir(p.leer + pedido.tokenAcceso)), p.ficha);
      await aviso("1.00", precio);
      assert.equal(await estadoDe(p, pedido.id), "CANCELADO");
    });

    test("un reembolso que no se entiende cierra el acceso", async () => {
      for (const datos of [{ monto: "x" }, { monto: "1.00", moneda: "EUR" }]) {
        const { pedido } = await conCompra(p);
        await avisoPayPal("REFUNDED", p.prefijo + pedido.id, datos);
        assert.equal(await estadoDe(p, pedido.id), "CANCELADO", JSON.stringify(datos));
      }
    });

    test("el enlace deja una cookie protegida", async () => {
      const { entrada } = await conCompra(p);
      const cookie = entrada.headers.getSetCookie().join("\n");
      for (const parte of [/HttpOnly/i, /Secure/i, /SameSite=lax/i]) assert.match(cookie, parte);
    });
  });
}

test("un mismo correo no crea más de 3 pedidos por hora, aunque se pidan a la vez", async () => {
  const email = correoNuevo();
  const r = await Promise.all(Array.from({ length: 10 }, () => visitante().pedir("/api/libros/comprar", { json: { libroId: "lib-pago", email } })));
  assert.equal(r.filter((x) => x.status === 200).length, 3);
  assert.equal(await db.pedidoLibro.count({ where: { emailComprador: email } }), 3);
});

test("una donación se confirma con el aviso de PayPal", async () => {
  await db.donacion.create({ data: { monto: 500, stripeId: "ORDEN-DON" } });
  await avisoPayPal("COMPLETED", "", { orden: "ORDEN-DON" });
  assert.equal((await db.donacion.findUniqueOrThrow({ where: { stripeId: "ORDEN-DON" } })).estado, "COMPLETADO");
});

test("una donación se reconoce por su identificador, también en el reembolso y el contracargo", async () => {
  for (const tipo of ["REFUNDED", "REVERSED"]) {
    assert.equal((await visitante().pedir("/api/donaciones/checkout", { json: { monto: 500 } })).status, 200);
    const customId = servicios.ordenes.at(-1)!.purchase_units[0].custom_id!;
    assert.match(customId, /^donacion:/);
    const estado = async () => (await db.donacion.findUniqueOrThrow({ where: { id: customId.slice("donacion:".length) } })).estado;
    await avisoPayPal("COMPLETED", customId);
    assert.equal(await estado(), "COMPLETADO");
    if (tipo === "REFUNDED") {
      await avisoPayPal(tipo, customId, { monto: "2.00", devuelto: "2.00" });
      assert.equal(await estado(), "COMPLETADO", "devolver una parte no anula la donación");
    }
    await avisoPayPal(tipo, customId); // estos avisos no traen el número de la orden
    assert.equal(await estado(), "CANCELADO", tipo);
  }
});

test("al volver de PayPal, una donación con el dinero en revisión no se da por cobrada", async () => {
  servicios.cobro = { status: "PENDING" };
  const d = await db.donacion.create({ data: { monto: 500, stripeId: "ORDEN-REVISION" } });
  await visitante().pedir(`/donar/gracias?donacion_id=${d.id}&token=ORDEN-REVISION`);
  assert.equal((await db.donacion.findUniqueOrThrow({ where: { id: d.id } })).estado, "PENDIENTE");
});

test("al volver de PayPal, una donación solo se confirma con su propia orden", async () => {
  const mia = await db.donacion.create({ data: { monto: 500, stripeId: "ORDEN-MIA" } });
  await db.donacion.create({ data: { monto: 100, stripeId: "ORDEN-AJENA" } });
  const estado = async () => (await db.donacion.findUniqueOrThrow({ where: { id: mia.id } })).estado;
  await visitante().pedir(`/donar/gracias?donacion_id=${mia.id}&token=ORDEN-AJENA`);
  assert.equal(await estado(), "PENDIENTE");
  assert.deepEqual(servicios.capturas, []);
  await visitante().pedir(`/donar/gracias?donacion_id=${mia.id}&token=ORDEN-MIA`);
  assert.equal(await estado(), "COMPLETADO");
});

test("el sitio muestra la dirección pública de contacto, no la de avisos internos, y las respuestas llegan a ella", async () => {
  const publica = "contacto@rauldubon.org";
  for (const ruta of ["/", "/privacidad", "/terminos", "/donar", "/recursos/recurso-de-pago"]) {
    const html = await (await visitante().pedir(ruta)).text();
    assert.ok(html.includes(`mailto:${publica}`), ruta);
    assert.deepEqual([...new Set(html.match(/mailto:[^"?\\]+/g))], [`mailto:${publica}`], ruta);
    assert.ok(!html.includes("administracion@ejemplo.org"), ruta);
  }
  const aviso = await (await visitante().pedir("/privacidad")).text();
  assert.ok(aviso.includes("Mejicanos, San Salvador Centro"));
  assert.ok(!/href="tel:|\+503/.test(aviso));
  const { customId, email } = await comprar(PRODUCTOS[0]);
  await avisoPayPal("COMPLETED", customId);
  assert.equal([correosPara(email)[0].reply_to].flat()[0], publica);
  assert.equal(correosPara(email)[0].from, `Raúl Dubón <${publica}>`);
});

describe("Aviso de mensajes nuevos en el buzón", () => {
  const ADMIN = "administracion@ejemplo.org";
  const PUBLICA = "contacto@rauldubon.org";
  /** Lo que envía Resend cuando entra un correo, firmado como lo firma Resend. */
  function entra(datos: Record<string, unknown> = {}, { id = `msg_${++serie}`, hace = 0, tipo = "email.received", alterar = false, firmar = true } = {}) {
    const cuerpo = { type: tipo, created_at: new Date().toISOString(), data: { email_id: "e1", from: "Ana <ana@ejemplo.org>", to: [PUBLICA], cc: [], bcc: [], received_for: [PUBLICA], subject: "Consulta", attachments: [], ...datos } };
    const t = String(Math.floor(Date.now() / 1000) - hace);
    const clave = Buffer.from(CLAVE_AVISOS_CORREO.slice("whsec_".length), "base64");
    const firma = createHmac("sha256", clave).update(`${id}.${t}.${JSON.stringify(cuerpo)}`).digest("base64");
    if (alterar) cuerpo.data.subject = "Otro asunto";
    return visitante().pedir("/api/correo/entrante", {
      json: cuerpo,
      headers: firmar ? { "svix-id": id, "svix-timestamp": t, "svix-signature": `v1,${firma}` } : {},
    });
  }
  beforeEach(async () => { await db.rateLimitDb.deleteMany(); });

  test("avisa una sola vez, con remitente y asunto y sin código de quien escribe", async () => {
    const id = `msg_${++serie}`;
    const datos = { subject: "Hola <img src=x onerror=alert(1)>\r\nBcc: otro@ejemplo.org", attachments: [{ id: "a" }] };
    assert.equal((await entra(datos, { id })).status, 200);
    assert.equal((await entra(datos, { id })).status, 200);
    const [aviso, ...mas] = correosPara(ADMIN);
    assert.equal(mas.length, 0);
    assert.ok(aviso.html?.includes("ana@ejemplo.org"));
    assert.ok(!aviso.html?.includes("<img"));
    assert.ok(!/[\r\n]/.test(aviso.subject));
    assert.deepEqual([aviso.to].flat(), [ADMIN]);
  });

  test("rechaza lo que no trae la firma de Resend, viene alterado o es viejo", async () => {
    for (const r of [await entra({}, { firmar: false }), await entra({}, { alterar: true }), await entra({}, { hace: 3600 })]) assert.equal(r.status, 401);
    assert.equal(servicios.correos.length, 0);
  });

  test("no avisa de otros buzones, de otros eventos ni de los correos del propio sitio", async () => {
    const otro = { to: ["otro@ejemplo.org"], received_for: ["otro@ejemplo.org"] };
    for (const r of [await entra(otro), await entra({}, { tipo: "email.delivered" }), await entra({ from: `Sitio <${PUBLICA}>` }), await entra({ from: PUBLICA.toUpperCase() })]) assert.equal(r.status, 200);
    assert.equal(servicios.correos.length, 0);
  });

  test("avisa también si la dirección va en copia o en copia oculta", async () => {
    await entra({ to: ["otro@ejemplo.org"], cc: [PUBLICA], received_for: [] });
    await entra({ to: ["otro@ejemplo.org"], received_for: [PUBLICA] });
    assert.equal(correosPara(ADMIN).length, 2);
  });

  test("una avalancha de mensajes no gasta el cupo de correos", async () => {
    for (let i = 0; i < 25; i++) assert.equal((await entra()).status, 200);
    const avisos = correosPara(ADMIN);
    assert.equal(avisos.length, 20);
    assert.deepEqual(avisos.map((a) => a.html?.includes("último aviso")), [...Array(19).fill(false), true]);
  });

  test("si el aviso no sale, Resend lo reintenta y llega una vez", async () => {
    const id = `msg_${++serie}`;
    servicios.resendCaido = true;
    assert.equal((await entra({}, { id })).status, 500);
    servicios.resendCaido = false;
    assert.equal((await entra({}, { id })).status, 200);
    assert.equal(correosPara(ADMIN).length, 1);
  });
});

describe("Acceso", () => {
  const caducado = { expiraAccesoAt: new Date(Date.now() - DIA) };

  test("el artículo de pago no se filtra por ninguna página pública", async () => {
    const quien = visitante();
    for (const ruta of ["/publicaciones/articulo-de-pago", "/publicaciones/articulo-de-pago/pdf", "/publicaciones", "/", "/sitemap.xml", "/api/publicaciones"]) {
      for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
        const r = await quien.pedir(ruta, { headers });
        assert.ok(!(await r.text()).includes(SECRETO), `${ruta} muestra el texto de pago`);
      }
    }
    assert.match(await (await quien.pedir("/publicaciones/articulo-de-pago")).text(), /3\.00/);
  });

  test("el buscador no revela qué dice un texto de pago, pero sí lo encuentra por su título", async () => {
    const encuentra = async (q: string, slug: string) =>
      (await (await visitante().pedir(`/publicaciones?q=${encodeURIComponent(q)}`)).text()).includes(`/publicaciones/${slug}`);
    assert.equal(await encuentra("FRASE-QUE-SOLO-LEE", "articulo-de-pago"), false);
    assert.equal(await encuentra("artículo FRASE-QUE-SOLO-LEE", "articulo-de-pago"), false);
    assert.equal(await encuentra("artículo de pago", "articulo-de-pago"), true);
    assert.equal(await encuentra("abierto para todo el mundo", "articulo-libre"), true, "los textos abiertos se buscan completos");
  });

  test("un borrador no muestra ni el título a quien adivina su dirección", async () => {
    const comun = { publicado: false, contenido: "CUERPO-SIN-PUBLICAR" };
    await db.publicacion.create({ data: { slug: "borrador", titulo: "TITULO-SIN-PUBLICAR", resumen: "", ...comun } });
    await db.recursoHtml.create({ data: { slug: "recurso-borrador", titulo: "TITULO-SIN-PUBLICAR", descripcion: "RESUMEN-SIN-PUBLICAR", ...comun } });
    for (const ruta of ["/publicaciones/borrador", "/publicaciones/borrador/pdf", "/recursos/recurso-borrador"]) {
      const r = await visitante().pedir(ruta);
      assert.equal(r.status, 404, ruta);
      assert.ok(!/SIN-PUBLICAR/.test(await r.text()), ruta);
    }
    assert.match(await (await (await entrar()).pedir("/publicaciones/borrador")).text(), /CUERPO-SIN-PUBLICAR/);
  });

  test("quien compró el artículo lo lee completo; al caducar vuelve el muro", async () => {
    const { quien, pedido } = await conCompra(producto("artículo"));
    assert.ok((await (await quien.pedir("/publicaciones/articulo-de-pago")).text()).includes(SECRETO));
    assert.ok((await (await quien.pedir("/publicaciones/articulo-de-pago/pdf")).text()).includes(SECRETO));
    await db.pedidoContenido.update({ where: { id: pedido.id }, data: caducado });
    assert.ok(!(await (await quien.pedir("/publicaciones/articulo-de-pago")).text()).includes(SECRETO));
  });

  test("el libro de pago solo se descarga con compra; el gratis, siempre", async () => {
    const nadie = visitante();
    assert.equal(destino(await nadie.pedir("/api/libros/libro-de-pago/descargar")), "/libros/libro-de-pago");
    const gratis = await nadie.pedir("/api/libros/libro-gratis/descargar");
    assert.match(gratis.headers.get("content-disposition") ?? "", /raul-dubon_libro-gratis\.pdf/);
    assert.deepEqual(Buffer.from(await gratis.arrayBuffer()), PDF);
  });

  const DESCARGAS = [
    { p: producto("libro"), ruta: "/api/libros/libro-de-pago/descargar", contiene: PDF.toString() },
    { p: producto("recurso"), ruta: "/api/recursos/recurso-de-pago/descargar", contiene: SECRETO },
    { p: producto("tablero"), ruta: "/api/dashboard/tablero-de-pago/descargar", contiene: XLSX.toString() },
  ];
  for (const { p, ruta, contiene } of DESCARGAS) {
    test(`${p.nombre}: ${LIMITE_DESCARGAS} descargas y ni una más, aunque se pidan a la vez`, async () => {
      const { quien } = await conCompra(p);
      const rs = await Promise.all(Array.from({ length: LIMITE_DESCARGAS + 3 }, () => quien.pedir(ruta)));
      const buenas = rs.filter((r) => r.status === 200);
      assert.equal(buenas.length, LIMITE_DESCARGAS);
      for (const r of buenas) {
        assert.match(r.headers.get("content-disposition") ?? "", /filename="raul-dubon_/);
        const texto = await r.text();
        assert.ok(texto.includes(contiene));
        assert.equal(texto.includes("https://rauldubon.org/recursos/recurso-de-pago"), p.nombre === "recurso");
      }
      assert.match(destino(await quien.pedir(ruta)), /acceso=limite/);
    });

    test(`${p.nombre}: la descarga caduca; una compra anterior a la política (sin fecha) no`, async () => {
      const { quien, pedido } = await conCompra(p);
      await p.pedidos().update({ where: { id: pedido.id }, data: caducado });
      assert.match(destino(await quien.pedir(ruta)), /acceso=caducado/);
      const antigua = await conCompra(p, { expiraAccesoAt: null });
      assert.equal((await antigua.quien.pedir(ruta)).status, 200);
    });
  }

  test("la compra de un producto no abre otro", async () => {
    const { quien, pedido } = await conCompra(producto("recurso"));
    const otro = await db.recursoHtml.create({ data: { slug: "otro-de-pago", titulo: "Otro", descripcion: "d", contenido: SECRETO, publicado: true, esPremium: true, precioCentavos: 100 } });
    quien.galletas.set(`rec_${otro.id.slice(0, 16)}`, pedido.tokenAcceso);
    assert.equal((await quien.pedir("/api/recursos/otro-de-pago/html")).status, 402);
  });

  test("recurso y tablero: sin compra, muro; con compra caducada, se siguen viendo en pantalla", async () => {
    const nadie = visitante();
    assert.equal((await nadie.pedir("/api/recursos/recurso-de-pago/html")).status, 402);
    const ficha = await (await nadie.pedir("/api/dashboard/tablero-de-pago")).text();
    assert.ok(ficha.includes('"requiereAcceso":true') && !ficha.includes(SECRETO) && !ficha.includes("archivoUrl"));
    const recurso = await conCompra(producto("recurso"), caducado);
    assert.ok((await (await recurso.quien.pedir("/api/recursos/recurso-de-pago/html")).text()).includes(SECRETO));
    const tablero = await conCompra(producto("tablero"), caducado);
    assert.ok((await (await tablero.quien.pedir("/api/dashboard/tablero-de-pago")).text()).includes(SECRETO));
  });
});

// ── Administración ──
async function entrar(): Promise<Visitante> {
  const quien = visitante();
  assert.equal((await quien.pedir("/api/admin/login", { json: { clave: CLAVE_ADMIN } })).status, 200);
  return quien;
}

describe("Administración", () => {
  const raiz = path.resolve(__dirname, "../app/api/admin");
  const rutas = (readdirSync(raiz, { recursive: true }) as string[])
    .filter((f) => path.basename(f) === "route.ts" && !/^(login|logout)\//.test(f))
    .flatMap((f) => {
      const codigo = readFileSync(path.join(raiz, f), "utf8");
      const url = `/api/admin/${path.dirname(f).replace(/\[[^\]]+\]/g, "no-existe")}`;
      return [...codigo.matchAll(/export (?:async function|const) (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => ({ metodo: m[1], url }));
    });

  test("una clave equivocada no entra", async () => {
    const quien = visitante();
    assert.equal((await quien.pedir("/api/admin/login", { json: { clave: "otra" } })).status, 401);
    assert.equal(quien.galletas.size, 0);
  });

  test("el límite de intentos aguanta peticiones a la vez, y se levanta al pasar el plazo", async () => {
    const quien = visitante();
    const probar = async (clave: string) => (await quien.pedir("/api/admin/login", { json: { clave } })).status;
    const aLaVez = async () => (await Promise.all(Array.from({ length: 60 }, () => probar("otra")))).filter((e) => e === 401).length;
    assert.equal(await aLaVez(), 5);
    assert.equal(await probar(CLAVE_ADMIN), 429, "bloqueado: ni la clave correcta entra");
    const pasado = new Date(Date.now() - 1000);
    await db.rateLimitDb.updateMany({ where: { clave: { endsWith: ":login" } }, data: { resetAt: pasado, bloqueadoHasta: pasado } });
    assert.equal(await aLaVez(), 5, "el plazo nuevo también cuenta bien desde la primera");
  });

  test("un tablero de pago no puede quedarse sin precio; si pasara, queda cerrado y no gratis", async () => {
    const id = "tab-sin-precio";
    await db.tablero.create({
      data: { id, slug: id, titulo: "T", archivoUrl: "pago.xlsx", archivoNombre: "pago.xlsx", preview: `{"nota":"${SECRETO}"}`, publicado: true, esPremium: true, precioCentavos: 900 },
    });
    const admin = await entrar();
    const cambiar = async (json: Record<string, unknown>) => (await admin.pedir(`/api/admin/tableros/${id}`, { method: "PUT", json })).status;
    const guardado = () => db.tablero.findUniqueOrThrow({ where: { id }, select: { esPremium: true, precioCentavos: true } });
    for (const json of [{ precioCentavos: null }, { precioCentavos: 0 }, { precioCentavos: 99 }, { esPremium: true, precioCentavos: null }]) {
      assert.equal(await cambiar(json), 400, JSON.stringify(json));
      assert.deepEqual(await guardado(), { esPremium: true, precioCentavos: 900 });
    }
    assert.equal(await cambiar({ titulo: "Otro título" }), 200);
    assert.equal(await cambiar({ precioCentavos: 500 }), 200);

    await db.tablero.update({ where: { id }, data: { precioCentavos: null } });
    const ficha = await (await visitante().pedir(`/api/dashboard/${id}`)).text();
    assert.ok(!ficha.includes(SECRETO));
    assert.equal((await visitante().pedir(`/api/dashboard/${id}/descargar`)).status, 402);

    assert.equal(await cambiar({ esPremium: false, precioCentavos: null }), 200, "dejarlo gratis a propósito sí se puede");
    assert.ok((await (await visitante().pedir(`/api/dashboard/${id}`)).text()).includes("FRASE-QUE-SOLO-LEE"));
  });

  test("ninguna ruta de administración responde sin sesión, ni con una sesión cerrada", async () => {
    assert.ok(rutas.length > 50, `solo se encontraron ${rutas.length} rutas`);
    const cerrada = await entrar();
    const galleta = new Map(cerrada.galletas);
    assert.equal((await cerrada.pedir("/api/admin/resumen")).status, 200);
    await cerrada.pedir("/api/admin/logout", { method: "POST" });
    galleta.forEach((v, k) => cerrada.galletas.set(k, v)); // alguien guardó la cookie de antes

    for (const quien of [visitante(), cerrada]) {
      const abiertas = await Promise.all(
        rutas.map(async ({ metodo, url }) => {
          const r = await quien.pedir(url, metodo === "GET" ? {} : { method: metodo, json: {} });
          return r.status === 401 ? null : `${metodo} ${url} → ${r.status}`;
        }),
      );
      assert.deepEqual(abiertas.filter(Boolean), []);
    }
    for (const pagina of ["configuracion", "juego", "nueva", "comics/infografias", "recursos/titulos", "series/importar", "editar/art-pago"]) {
      assert.equal(destino(await cerrada.pedir(`/admin/${pagina}`)), "/admin/login", pagina);
    }
  });

  test("renovar el enlace de un comprador reinicia plazo y descargas", async () => {
    const admin = await entrar();
    const { pedido } = await conCompra(producto("libro"), { expiraAccesoAt: new Date(Date.now() - DIA), descargas: LIMITE_DESCARGAS });
    assert.equal((await admin.pedir(`/api/admin/ventas-libros/${pedido.id}/reenviar`, { method: "POST" })).status, 200);
    const nuevo = await db.pedidoLibro.findUniqueOrThrow({ where: { id: pedido.id } });
    assert.equal(nuevo.descargas, 0);
    assert.ok(nuevo.expiraAccesoAt! > new Date(Date.now() + (VENTANA_ACCESO_DIAS - 1) * DIA));
  });
});

describe("Infografías", () => {
  const ficha = (numero: number, dias: number, cambios: Record<string, unknown> = {}) => ({
    numero, titulo: `Infografía de prueba ${numero}`, descripcion: `Bajada ${numero}`, tema: "Político",
    publicarAt: new Date(Date.now() + dias * DIA).toISOString(),
    contenido: `## La idea\n\nTexto legible ${numero}.\n\n<script>alert(1)</script>`, textoAlternativo: `Dibujo ${numero}`, ...cambios,
  });
  const cargar = async (admin: Visitante, fichas: unknown[]) => admin.pedir("/api/admin/comics/infografias", { json: { fichas } });
  const ruta = (n: number) => `/comics/infografia-de-prueba-${n}`;
  const conImagen = async (n: number) => {
    const { id } = await db.comic.findUniqueOrThrow({ where: { slug: `infografia-de-prueba-${n}` } });
    await db.paginaComic.create({ data: { comicId: id, orden: 1, imageUrl: `https://almacen.ejemplo.org/${n}.png` } });
    return id;
  };
  beforeEach(async () => { await db.comic.deleteMany(); });

  test("cada una aparece en su fecha y con su imagen; antes no existe para el público", async () => {
    const admin = await entrar();
    const fichas = [ficha(1, -1), ficha(2, 3), ficha(3, -1)]; // publicada, programada y sin imagen
    assert.deepEqual(await (await cargar(admin, fichas)).json(), { creadas: 3, actualizadas: 0 });
    await conImagen(1);
    await conImagen(2);
    await cargar(admin, fichas);

    const quien = visitante();
    const [lista, mapa] = await Promise.all(["/comics", "/sitemap.xml"].map(async (u) => (await quien.pedir(u)).text()));
    for (const html of [lista, mapa]) {
      assert.ok(html.includes("infografia-de-prueba-1"));
      assert.ok(!html.includes("infografia-de-prueba-2") && !html.includes("infografia-de-prueba-3"));
    }
    const abierta = await quien.pedir(ruta(1));
    const html = await abierta.text();
    assert.equal(abierta.status, 200);
    assert.ok(html.includes("Texto legible 1.") && html.includes('alt="Dibujo 1"'));
    assert.ok(!html.includes("<script>alert(1)"));
    for (const n of [2, 3]) {
      const r = await quien.pedir(ruta(n));
      assert.equal(r.status, 404);
      assert.ok(!(await r.text()).includes(`Infografía de prueba ${n}`), "el título no se adelanta");
    }
    const previa = await (await admin.pedir(ruta(2))).text();
    assert.ok(previa.includes("Solo usted la ve.") && previa.includes("Texto legible 2."));
  });

  test("sin fecha se ve desde que tiene su imagen, y la fecha se puede poner y quitar después", async () => {
    const admin = await entrar();
    const sinFecha = ficha(1, 0, { publicarAt: undefined });
    const ver = async () => (await visitante().pedir(ruta(1))).status;
    await cargar(admin, [sinFecha]);
    assert.equal(await ver(), 404, "todavía sin imagen");
    const id = await conImagen(1);
    const pagina = await visitante().pedir(ruta(1));
    assert.equal(pagina.status, 200);
    assert.ok(!(await pagina.text()).includes("<time"), "sin fecha no se muestra ninguna");

    const guardar = (publicarAt: unknown) => admin.pedir(`/api/admin/comics/${id}`, { method: "PUT", json: { titulo: "Infografía de prueba 1", descripcion: "x", publicado: true, publicarAt } });
    assert.equal((await guardar(new Date(Date.now() + 5 * DIA).toISOString())).status, 200);
    assert.equal(await ver(), 404, "programada desde el editor");
    await cargar(admin, [sinFecha]);
    assert.equal(await ver(), 404, "volver a cargar los textos no borra la fecha puesta a mano");
    assert.equal((await guardar("")).status, 400);
    assert.equal((await guardar(null)).status, 200);
    assert.equal(await ver(), 200);
  });

  test("se agrupan por tema y cada página lleva a otras del mismo tema", async () => {
    const admin = await entrar();
    const sinFecha = { publicarAt: undefined };
    await cargar(admin, [...[1, 2, 3, 4, 5, 6].map((n) => ficha(n, 0, sinFecha)), ficha(7, 0, { ...sinFecha, tema: "Teórico" }), ficha(8, 9, { tema: "Teórico" })]);
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) await conImagen(n);
    await cargar(admin, [ficha(1, 0, sinFecha)]); // refresca el listado
    const enlaces = async (u: string) => {
      const html = await (await visitante().pedir(u)).text();
      return { html, numeros: [...html.matchAll(/href="\/comics\/infografia-de-prueba-(\d)"/g)].map((m) => Number(m[1])) };
    };
    const todas = await enlaces("/comics");
    assert.deepEqual(todas.numeros, [7, 1, 2, 3, 4]);
    assert.match(todas.html.replace(/<!-- -->/g, ""), /Ver las 6 de tema político/);
    assert.deepEqual((await enlaces("/comics?tema=politico")).numeros, [1, 2, 3, 4, 5, 6]);
    assert.deepEqual((await enlaces(ruta(5))).numeros, [6, 1, 2, 3]);
    assert.deepEqual((await enlaces(ruta(7))).numeros, [], "la programada no se adelanta");
  });

  test("el archivo entra completo o no entra, y no pisa un cómic", async () => {
    const admin = await entrar();
    await db.comic.create({ data: { titulo: "Mi cómic", slug: "mi-comic", descripcion: "x", publicado: true } });
    const malas: Record<string, unknown>[] = [{ tema: "Otro" }, { publicarAt: "mañana" }, { contenido: "" }, { numero: 0 }, { titulo: "" }, { titulo: "Infografía de prueba 1" }];
    for (const m of malas) assert.equal((await cargar(admin, [ficha(1, 1), ficha(2, 1, m)])).status, 400, JSON.stringify(m));
    assert.equal((await cargar(admin, [ficha(1, 1), ficha(2, 1, { titulo: "Mi cómic" })])).status, 409);
    assert.equal((await cargar(admin, [])).status, 400);
    assert.equal(await db.comic.count(), 1);
  });

  test("volver a cargar actualiza el texto sin quitar la pausa; pausar no borra nada", async () => {
    const admin = await entrar();
    await cargar(admin, [ficha(1, -1)]);
    const id = await conImagen(1);
    const pausa = { titulo: "Infografía de prueba 1", descripcion: "Bajada 1", publicado: false };
    assert.equal((await admin.pedir(`/api/admin/comics/${id}`, { method: "PUT", json: pausa })).status, 200);
    assert.equal((await visitante().pedir(ruta(1))).status, 404);
    await cargar(admin, [ficha(1, -1, { contenido: "Texto nuevo" })]);
    const c = await db.comic.findUniqueOrThrow({ where: { id }, include: { paginas: true } });
    assert.deepEqual([c.publicado, c.contenido, c.tema, c.paginas.length], [false, "Texto nuevo", "Político", 1]);
    for (const malo of [{ tema: "Otro" }, { publicarAt: "nunca" }, { contenido: 5 }]) {
      assert.equal((await admin.pedir(`/api/admin/comics/${id}`, { method: "PUT", json: { ...pausa, ...malo } })).status, 400);
    }
  });

  test("subir otra vez la imagen reemplaza a la anterior y no acepta imágenes de otro sitio", async () => {
    const admin = await entrar();
    await cargar(admin, [ficha(1, -1)]);
    const id = await conImagen(1);
    const subir = (imageUrl: string) => admin.pedir(`/api/admin/comics/${id}/paginas`, { json: { imageUrl, reemplazar: true } });
    assert.equal((await subir("https://otro.ejemplo.org/x.png")).status, 400);
    const nueva = "https://127.0.0.1/storage/v1/object/public/comics/nueva.png";
    assert.equal((await subir(nueva)).status, 201);
    assert.deepEqual((await db.paginaComic.findMany({ where: { comicId: id } })).map((p) => [p.imageUrl, p.orden]), [[nueva, 1]]);
  });

  test("el boletín acompaña a su infografía: no la reemplaza ni se publica sin ella", async () => {
    const admin = await entrar();
    await cargar(admin, [ficha(1, -1)]);
    const { id } = await db.comic.findUniqueOrThrow({ where: { slug: "infografia-de-prueba-1" } });
    const subir = async (nombre: string, caption?: string) => {
      const r = await admin.pedir(`/api/admin/comics/${id}/paginas`, { json: { imageUrl: `https://127.0.0.1/storage/v1/object/public/comics/${nombre}`, caption, reemplazar: true } });
      assert.equal(r.status, 201);
    };
    const guardadas = async () => (await db.paginaComic.findMany({ where: { comicId: id }, orderBy: { orden: "asc" } })).map((p) => `${p.orden} ${p.imageUrl.split("/").pop()}`);
    const ver = async () => visitante().pedir(ruta(1));

    await subir("largo.png", "__boletin__");
    assert.equal((await ver()).status, 404);
    assert.ok(!(await (await visitante().pedir("/comics")).text()).includes("infografia-de-prueba-1"));
    await subir("alta.png");
    await subir("largo2.png", "__boletin__");
    assert.deepEqual(await guardadas(), ["1 alta.png", "2 largo2.png"]);
    const html = await (await ver()).text();
    assert.ok(html.includes("alta.png?download=infografia-de-prueba-1.png") && html.includes("largo2.png?download=infografia-de-prueba-1-boletin.png"));

    const principal = await db.paginaComic.findFirstOrThrow({ where: { comicId: id, orden: 1 } });
    assert.equal((await admin.pedir(`/api/admin/comics/${id}/paginas`, { method: "DELETE", json: { paginaId: principal.id } })).status, 200);
    assert.deepEqual(await guardadas(), ["2 largo2.png"]);
    assert.equal((await ver()).status, 404);
  });
});

test("el panel muestra los nombres de las variables que sobran, nunca sus valores", () => {
  const entorno = { DATABASE_URL: "a", SOBRANTE: "valor-secreto", VERCEL_URL: "b", NODE_ENV: "c", NEXT_PUBLIC_SOBRA: "d", AWS_REGION: "e", npm_config: "f" };
  assert.deepEqual(variablesSinUso(entorno), ["NEXT_PUBLIC_SOBRA", "SOBRANTE"]);
});

test("un «correo para avisos» que no es un correo cuenta como faltante, y su valor no se muestra", () => {
  const previo = process.env.ADMIN_EMAIL;
  const ver = () => estadoConfiguracion().find((v) => v.nombre === "ADMIN_EMAIL");
  try {
    process.env.ADMIN_EMAIL = "valor-que-no-es-correo";
    assert.equal(correoDeVariable("ADMIN_EMAIL"), null);
    assert.equal(ver()?.presente, false);
    assert.match(ver()?.siFalta ?? "", /no es una dirección de correo/);
    assert.ok(!JSON.stringify(estadoConfiguracion()).includes("valor-que-no-es-correo"));
    process.env.ADMIN_EMAIL = " persona@ejemplo.org ";
    assert.equal(correoDeVariable("ADMIN_EMAIL"), "persona@ejemplo.org");
    assert.equal(ver()?.presente, true);
  } finally {
    if (previo === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = previo;
  }
});
describe("Descargas", () => {
  const DESDE_LA_PAGINA = { "Sec-Fetch-Site": "same-origin", "x-vercel-ip-country": "SV" };
  const casos = [
    { tipo: "libro", ruta: "/api/libros/libro-gratis/descargar", filas: () => db.descargaLibro.findMany({ where: { libroId: "lib-gratis" }, orderBy: { creadoAt: "asc" } }), vaciar: () => db.descargaLibro.deleteMany() },
    { tipo: "recurso", ruta: "/api/recursos/recurso-libre/descargar", filas: () => db.descargaRecurso.findMany({ orderBy: { creadoAt: "asc" } }), vaciar: () => db.descargaRecurso.deleteMany() },
    { tipo: "tablero", ruta: "/api/dashboard/tablero-libre/descargar", filas: () => db.descargaTablero.findMany({ orderBy: { creadoAt: "asc" } }), vaciar: () => db.descargaTablero.deleteMany() },
  ];
  before(async () => {
    await db.recursoHtml.create({ data: { slug: "recurso-libre", titulo: "Recurso libre", descripcion: "d", contenido: "<p>abierto</p>", publicado: true } });
    await db.tablero.create({ data: { slug: "tablero-libre", titulo: "Tablero libre", archivoUrl: "pago.xlsx", archivoNombre: "libre.xlsx", preview: "{}", publicado: true } });
  });

  for (const { tipo, ruta, filas, vaciar } of casos) {
    test(`${tipo}: se anota si salió de la página o se pidió directamente; ni HEAD ni el administrador cuentan`, async () => {
      await vaciar();
      const quien = visitante();
      assert.equal((await quien.pedir(ruta, { headers: DESDE_LA_PAGINA })).status, 200);
      assert.ok(await esperar(async () => (await filas()).length === 1));
      assert.equal((await (await entrar()).pedir(ruta, { headers: DESDE_LA_PAGINA })).status, 200);
      assert.equal((await quien.pedir(ruta, { method: "HEAD" })).status, 200);
      assert.equal((await quien.pedir(ruta)).status, 200);
      assert.ok(await esperar(async () => (await filas()).length >= 2));
      await new Promise((r) => setTimeout(r, 200));
      assert.deepEqual((await filas()).map(({ pais, desdeEnlace }) => ({ pais, desdeEnlace })), [
        { pais: "SV", desdeEnlace: true },
        { pais: null, desdeEnlace: false },
      ]);
    });
  }

  test("el número público de un libro no suma las directas o automáticas, pero conserva las anteriores a la medición", async () => {
    const { id } = await db.libro.create({
      data: {
        slug: "libro-conteo", titulo: "Libro conteo", descripcion: "d", precioCentavos: 0, urlPdf: "pdfs/gratis.pdf", publicado: true,
        descargas: { create: [{}, { desdeEnlace: true }, { desdeEnlace: true }, { desdeEnlace: false }] },
      },
    });
    const ficha = await (await visitante().pedir("/libros/libro-conteo")).text();
    assert.equal(ficha.match(/>(\d+)(?:<!-- -->)? descargas</)?.[1], "3");
    const lista = (await (await visitante().pedir("/api/libros")).json()) as { id: string; _count: { descargas: number } }[];
    assert.equal(lista.find((l) => l.id === id)?._count.descargas, 3);
    await db.libro.delete({ where: { id } });
  });

  test("PDF de un texto: abrir la dirección no cuenta; pulsar sí, salvo el administrador", async () => {
    const quien = visitante();
    const filas = () => db.descargaPdf.findMany({ where: { publicacionId: "art-libre" }, select: { desdeEnlace: true } });
    assert.equal((await quien.pedir("/publicaciones/articulo-libre/pdf")).status, 200);
    assert.deepEqual(await filas(), []);
    const pulsar = (desde: Visitante) => desde.pedir("/api/track/pdf", { json: { publicacionId: "art-libre" } });
    assert.equal((await pulsar(await entrar())).status, 200);
    assert.deepEqual(await filas(), []);
    assert.equal((await pulsar(quien)).status, 200);
    assert.deepEqual(await filas(), [{ desdeEnlace: true }]);
  });
});

describe("Visitas", () => {
  test("cuenta la visita una vez y marca aparte las que tienen actividad", async () => {
    const quien = visitante();
    const contar = async (extra = {}, desde = quien) =>
      (await (await desde.pedir("/api/track", { json: { tipo: "publicacion", contenidoId: "art-libre", ...extra } })).json()) as { ok: boolean; vista?: string };
    const filas = () => db.vistaPublicacion.findMany({ where: { publicacionId: "art-libre" }, select: { conActividad: true } });
    await contar({ actividad: true, vista: "no-existe" });
    assert.deepEqual(await filas(), [], "la señal de actividad no crea visitas");
    const { vista } = await contar();
    assert.ok(vista);
    assert.equal((await contar()).vista, vista, "recargar no crea otra visita");
    await contar({ actividad: true });
    await contar({ actividad: true, vista, contenidoId: "art-pago" });
    assert.deepEqual(await filas(), [{ conActividad: false }], "sin el identificador de esa visita no marca nada");
    await contar({ actividad: true, vista }, visitante());
    await contar();
    assert.deepEqual(await filas(), [{ conActividad: true }], "la marca llega aunque cambie la dirección");
    await contar({}, visitante());

    // Una descarga anterior a la medición: el panel la muestra aparte y no la suma.
    await db.descargaPdf.create({ data: { publicacionId: "art-pago", pais: "US" } });
    type Fila = { tipo: string; titulo: string; ruta: string; desdeEnlace: number; directas: number; sinClasificar: number; ultima: string };
    const metricas = (await (await (await entrar()).pedir("/api/admin/metricas")).json()) as {
      resumen: Record<string, unknown>; tablas: { descargasPorContenido: Fila[]; descargasPorPais: unknown };
    };
    const hoy = new Date().toISOString().slice(0, 10);
    const fila = (ruta: string) => metricas.tablas.descargasPorContenido.find((f) => f.ruta === ruta);
    const esperada = { desdeEnlace: 1, directas: 1, sinClasificar: 0, ultima: hoy };
    assert.deepEqual(fila("/libros/libro-gratis"), { tipo: "libro", titulo: "Libro gratis", ruta: "/libros/libro-gratis", ...esperada });
    assert.deepEqual(fila("/recursos/recurso-libre"), { tipo: "recurso", titulo: "Recurso libre", ruta: "/recursos/recurso-libre", ...esperada });
    assert.deepEqual(fila("/dashboard/tablero-libre"), { tipo: "tablero", titulo: "Tablero libre", ruta: "/dashboard/tablero-libre", ...esperada });
    assert.deepEqual(fila("/publicaciones/articulo-libre"), { tipo: "texto", titulo: "Artículo libre", ruta: "/publicaciones/articulo-libre", ...esperada, directas: 0 });
    assert.deepEqual(fila("/publicaciones/articulo-de-pago"), { tipo: "texto", titulo: "Artículo de pago", ruta: "/publicaciones/articulo-de-pago", desdeEnlace: 0, directas: 0, sinClasificar: 1, ultima: hoy });
    assert.deepEqual(metricas.resumen.descargas, { total: 4, esteMes: 4, sinConfirmarEsteMes: 4 });
    assert.deepEqual(metricas.tablas.descargasPorPais, [{ pais: "SV", total: 3 }, { pais: "Desconocido", total: 1 }]);
    assert.deepEqual(metricas.resumen.lectura, { medidas: 2, conActividad: 1 });
    assert.equal(metricas.resumen.totalVistas, 2);
  });
});

describe("Asistente", () => {
  const preguntar = (quien: Visitante, headers = {}) => quien.pedir("/api/chat", { json: { pregunta: "¿Qué es la hegemonía?" }, headers });

  test("cada visitante tiene sus 5 consultas al día, aunque las pida a la vez, y no gasta las de otros", async () => {
    const quien = visitante();
    const r = await Promise.all(Array.from({ length: 20 }, () => preguntar(quien)));
    const buenas = await Promise.all(r.filter((x) => x.status === 200).map(async (x) => ((await x.json()) as { restantes: number }).restantes));
    assert.deepEqual(buenas.sort(), [0, 1, 2, 3, 4]);
    assert.equal(servicios.preguntas.length, 5, "las demás no llegan al asistente");
    const sexta = await preguntar(quien);
    assert.equal(sexta.status, 429);
    assert.match(((await sexta.json()) as { mensaje: string }).mensaje, /Vuelve mañana/);
    assert.equal((await preguntar(visitante())).status, 200);
  });

  test("una pregunta mal formada no gasta consultas", async () => {
    const quien = visitante();
    for (let i = 0; i < 6; i++) assert.equal((await quien.pedir("/api/chat", { json: { pregunta: " " } })).status, 400);
    assert.equal(((await (await preguntar(quien)).json()) as { restantes: number }).restantes, 4);
  });

  test("al asistente le llega la firma del sitio, nunca la dirección de quien pregunta", async () => {
    await preguntar(visitante(), { "X-Sitio": "inventada", Cookie: "admin_auth=x" });
    const [{ cabeceras, cuerpo }] = servicios.preguntas;
    assert.equal(cabeceras["x-sitio"], createHmac("sha256", CLAVE_ASISTENTE).update("chat-sitio-v1").digest("hex"));
    assert.deepEqual(cuerpo, { pregunta: "¿Qué es la hegemonía?" });
    assert.ok(!/\b10\.0\.\d+\.\d+/.test(JSON.stringify(cabeceras)));
    assert.equal(cabeceras.cookie, undefined);
  });

  test("con un token del autor decide el asistente: el sitio no cuenta ni responde por él", async () => {
    const quien = visitante();
    for (let i = 0; i < 7; i++) assert.equal((await preguntar(quien, { "X-Premium-Token": "a.b.c" })).status, 200);
    assert.ok(servicios.preguntas.every((p) => p.cabeceras["x-sitio"] === undefined && p.cabeceras["x-premium-token"] === "a.b.c"));
  });
});

describe("Datos mal formados", () => {
  const compra = { email: "a@ejemplo.org", nombre: "Ana", website: "" };
  const CUERPOS: Record<string, Record<string, unknown>> = {
    "admin/login": { clave: "x" },
    chat: { pregunta: "¿Qué es el Estado?", contexto: "home" },
    "chat/feedback": { accion: "valorar", valor: "util" },
    comentarios: { publicacionId: "art-libre", autorNombre: "Ana", contenido: "Hola a todos", parentId: "no-existe" },
    comprar: { publicacionId: "art-pago", ...compra },
    cotizaciones: { nombre: "Ana", correo: "a@ejemplo.org", descripcion: "Necesito una consultoría", organizacion: "Org", servicioId: "no-existe" },
    "dashboard/comprar": { tableroId: "tab-pago", ...compra },
    "donaciones/checkout": { monto: 500, nombre: "Ana", correo: "a@ejemplo.org" },
    "libros/comprar": { libroId: "lib-pago", ...compra },
    reacciones: { publicacionId: "art-libre", tipo: "UTIL", sessionId: "3f1b6c0e-8a52-4d1f-9c11-0123456789ab" },
    "recursos/comprar": { recursoId: "rec-pago", ...compra },
    subscribe: { email: "mal-formado@ejemplo.org", nombre: "Ana" },
    track: { tipo: "publicacion", contenidoId: "art-libre", actividad: false, vista: "x" },
    "track/pdf": { publicacionId: "art-libre" },
  };

  test("están todas las rutas públicas que reciben JSON", () => {
    const raiz = path.resolve(__dirname, "../app/api");
    const publicas = (readdirSync(raiz, { recursive: true }) as string[])
      .filter((f) => path.basename(f) === "route.ts")
      .filter((f) => /^admin\/login\//.test(f) || !/^(admin|publicaciones)\//.test(f))
      .filter((f) => /\.json\(\)|leerCuerpo\(/.test(readFileSync(path.join(raiz, f), "utf8").replace(/Res\.json\(\)|res\.json\(\)/g, "")))
      .map((f) => path.dirname(f));
    assert.deepEqual(publicas.sort(), Object.keys(CUERPOS).sort());
  });

  for (const [ruta, bueno] of Object.entries(CUERPOS)) {
    test(`/api/${ruta} responde con un error claro, no con un fallo`, async () => {
      await db.rateLimitDb.deleteMany();
      const raros: unknown[] = [null, [], 5, "x", {}];
      for (const campo of Object.keys(bueno)) for (const v of [null, 5, {}, ["a"], `${bueno[campo]}\u0000`, "\ud800"]) raros.push({ ...bueno, [campo]: v });
      for (const json of raros) {
        const r = await visitante().pedir(`/api/${ruta}`, { json });
        assert.ok(r.status < 500 || (ruta === "subscribe" && r.status === 503), `${r.status} con ${JSON.stringify(json)}`);
      }
      for (const json of [null, [], 5, "x"]) assert.equal((await visitante().pedir(`/api/${ruta}`, { json })).status, 400, JSON.stringify(json));
    });
  }
});

describe("Boletín", () => {
  test("al terminar un artículo se invita a suscribirse; ante el muro de pago, no", async () => {
    const quien = visitante();
    const veces = async (slug: string) => (await (await quien.pedir(`/publicaciones/${slug}`)).text()).split('id="titulo-boletin"').length - 1;
    assert.equal(await veces("articulo-libre"), 1);
    assert.equal(await veces("articulo-de-pago"), 0);
  });

  test("suscribirse deja el correo pendiente y envía una confirmación", async () => {
    const email = correoNuevo();
    const nombre = "Premio en https://malo.example";
    assert.equal((await visitante().pedir("/api/subscribe", { json: { email, nombre, website: "" } })).status, 200);
    assert.equal((await db.subscription.findUniqueOrThrow({ where: { email } })).status, "PENDING");
    assert.equal(correosPara(email).length, 1);
    assert.ok(!correosPara(email)[0].html?.includes("malo.example"), "no se reenvía texto de un desconocido a una dirección sin confirmar");
  });

  test("abrir el enlace de baja no da de baja: hay que pulsar el botón", async () => {
    const estado = async (email: string) => (await db.subscription.findUniqueOrThrow({ where: { email } })).status;
    const { email, token } = await db.subscription.create({ data: { email: correoNuevo(), status: "ACTIVE" } });
    const pagina = `/suscribir/cancelar?token=${token}`;
    for (const html of [htmlNuevaPublicacion("T", "R", "s", token), htmlNuevaSerie({ titulo: "T", descripcion: "D", slug: "s", cantidad: 2, unidadPlural: "capítulos" }, token)]) {
      assert.ok(html.includes(pagina) && !html.includes("/api/subscribe/unsubscribe"));
    }
    // Los correos ya enviados llevan el enlace anterior.
    assert.equal(destino(await visitante().pedir(`/api/subscribe/unsubscribe?token=${token}`)), pagina);
    const html = await (await visitante().pedir(pagina)).text();
    assert.match(html, /<form[^>]*method="post"[^>]*>/i);
    assert.ok(html.includes('action="/api/subscribe/unsubscribe"') && html.includes(`value="${token}"`));
    assert.match(html, /<meta name="robots" content="noindex/);
    assert.equal(await estado(email), "ACTIVE");

    const pulsar = (body?: BodyInit) => visitante().pedir("/api/subscribe/unsubscribe", { method: "POST", body });
    for (const malo of [new URLSearchParams({ token: "otro" }), new URLSearchParams(), "basura", undefined]) {
      assert.equal(destino(await pulsar(malo)), "/suscribir/cancelado");
    }
    assert.equal(await estado(email), "ACTIVE");
    const r = await pulsar(new URLSearchParams({ token }));
    assert.equal(r.status, 303);
    assert.equal(destino(r), "/suscribir/cancelado");
    assert.equal(await estado(email), "UNSUBSCRIBED");
  });

  const olvidarLimites = () => db.rateLimitDb.deleteMany({ where: { clave: { contains: "/api/subscribe" } } });

  test("nadie puede llenar de confirmaciones el buzón de otra persona, aunque cambie de conexión", async () => {
    await olvidarLimites();
    const email = correoNuevo();
    const r = await Promise.all(Array.from({ length: 12 }, () => visitante().pedir("/api/subscribe", { json: { email } })));
    assert.equal(r.filter((x) => x.status === 200).length, 3);
    assert.equal(r.filter((x) => x.status === 429).length, 9);
    assert.equal(correosPara(email).length, 3);
  });

  test("una avalancha de altas no gasta el cupo de correos que usan las compras", async () => {
    await olvidarLimites();
    const r = await Promise.all(Array.from({ length: 60 }, () => visitante().pedir("/api/subscribe", { json: { email: correoNuevo() } })));
    assert.equal(r.filter((x) => x.status === 200).length, 50);
    assert.equal(servicios.correos.length, 50);
    assert.match(((await r.find((x) => x.status === 503)!.json()) as { error: string }).error, /mañana/);
    await olvidarLimites();
  });
});

describe("Respaldo", () => {
  const bajar = async (quien: Visitante, parte: string) => {
    const r = await quien.pedir(`/api/admin/respaldo?parte=${parte}`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get("cache-control") ?? "", /no-store/);
    return Buffer.from(await r.arrayBuffer());
  };

  test("trae todo, sin sesiones, y se restaura idéntico en una base vacía", async () => {
    const raizC = await db.comentario.create({ data: { publicacionId: "art-libre", autorNombre: "Ana", contenido: "Hola" } });
    await db.comentario.create({ data: { publicacionId: "art-libre", autorNombre: "Raúl", contenido: "¡Gracias! ñ «»", parentId: raizC.id, profundidad: 1 } });
    const bytes = await bajar(await entrar(), "datos");
    const zip = await JSZip.loadAsync(bytes);
    assert.ok((await zip.file("textos/articulo-de-pago.md")!.async("string")).includes(SECRETO));
    const fuera = ["EventoSeguridad", "RateLimitDb", "SesionAdmin"];
    const tablas = Object.keys((JSON.parse(await zip.file("indice.json")!.async("string")) as { filas: object }).filas);
    assert.deepEqual([...tablas, ...fuera].sort(), Prisma.dmmf.datamodel.models.map((m) => m.name).sort());
    for (const t of fuera) assert.equal(zip.file(`tablas/${t}.json`), null);

    const otra = await crearBase("pruebas_restauracion");
    try {
      await restaurar(otra, bytes);
      await assert.rejects(restaurar(otra, bytes), /no está vacía/);
      for (const t of tablas) {
        const leer = (c: PrismaClient) => c.$queryRawUnsafe<{ fila: string }[]>(`SELECT t::text AS fila FROM "${t}" t ORDER BY 1`);
        assert.deepEqual(await leer(otra), await leer(db), `la tabla ${t} no quedó igual`);
      }
    } finally {
      await borrarBase(otra, "pruebas_restauracion");
    }
  });

  test("los almacenes bajan completos, con sus carpetas", async () => {
    const admin = await entrar();
    for (const [parte, bucket] of [["libros", "libros"], ["comics", "comics"], ["tableros", "datos"]]) {
      const zip = await JSZip.loadAsync(await bajar(admin, parte), { checkCRC32: true });
      const esperados = servicios.archivos[bucket];
      assert.deepEqual(Object.values(zip.files).filter((f) => !f.dir).map((f) => f.name).sort(), Object.keys(esperados).sort());
      for (const [ruta, datos] of Object.entries(esperados)) assert.deepEqual(await zip.file(ruta)!.async("nodebuffer"), datos);
    }
  });

  test("si un archivo no se puede leer, la descarga falla: nunca entrega un respaldo incompleto como bueno", async () => {
    servicios.archivoIlegible = "tira/2.png";
    await assert.rejects(async () => {
      const r = await (await entrar()).pedir("/api/admin/respaldo?parte=comics");
      if (r.status !== 200) throw new Error("falló antes de empezar");
      await r.arrayBuffer();
    });
  });

  test("una parte desconocida se rechaza", async () => {
    assert.equal((await (await entrar()).pedir("/api/admin/respaldo?parte=__proto__")).status, 400);
  });
});

test("ninguna prueba salió a Internet ni al PayPal real", async () => {
  await esperar(() => false, 200);
  assert.equal(servicios.llamadasPaypalReal, 0);
  assert.doesNotMatch(registroDelSitio(), /salida a Internet bloqueada/);
});
