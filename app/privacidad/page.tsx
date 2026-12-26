import type { Metadata } from "next";
import Link from "next/link";
import { canonicalUrl, SITE_NAME } from "@/lib/seo";
import { CORREO_CONTACTO, DOMICILIO_PUBLICO } from "@/lib/contacto";
import { AVISO_VERSION, RETENCION_APORTES_DIAS } from "@/lib/privacidadConfig";
import BorrarAporte from "@/components/BorrarAporte";

const ACTUALIZADO = "26 de diciembre de 2026";

export const metadata: Metadata = {
  title: "Aviso de privacidad",
  description:
    "Qué datos recoge rauldubon.org, para qué, cuánto tiempo los conserva y cómo ejercer tus derechos. Recojo lo mínimo y lo protejo.",
  alternates: { canonical: canonicalUrl("/privacidad") },
  openGraph: {
    type: "article",
    title: "Aviso de privacidad — Raúl Dubón",
    description: "Qué datos recoge rauldubon.org, para qué y cómo ejercer tus derechos.",
    url: canonicalUrl("/privacidad"),
    siteName: SITE_NAME,
    locale: "es_ES",
  },
};

export default function PrivacidadPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
      <nav className="text-sm text-zinc-600 mb-8 flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-zinc-600 transition-colors">Inicio</Link>
        <span>/</span>
        <span className="text-zinc-600">Aviso de privacidad</span>
      </nav>

      <h1 className="text-3xl font-serif font-semibold text-zinc-900 mb-3">Aviso de privacidad</h1>
      <p className="text-sm text-zinc-500 mb-10">
        Última actualización: {ACTUALIZADO} · versión {AVISO_VERSION}
      </p>

      <div className="prose prose-zinc max-w-none prose-headings:font-serif prose-headings:font-semibold prose-a:text-brand-700">
        <p>
          Soy <strong>Raúl Dubón</strong> y este sitio (<strong>rauldubon.org</strong>) es mi espacio personal de
          divulgación académica. Mi regla es simple: <strong>recoger lo mínimo y proteger lo que recojo</strong>.
          Aquí te explico qué datos se manejan, para qué, por cuánto tiempo y cómo puedes decidir sobre ellos.
        </p>

        <div className="not-prose my-6 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-800">
          <p className="font-semibold mb-2">En resumen</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>No necesitas cuenta para leer. Solo pido datos cuando compras, donas, te suscribes, comentas o pides una cotización.</li>
            <li>No vendo tus datos ni los uso para publicidad.</li>
            <li>El asistente de IA <strong>no guarda tus preguntas</strong>, salvo que tú aceptes expresamente colaborar con una.</li>
            <li>Puedes pedirme ver, corregir o borrar tus datos, o retirar tu consentimiento, cuando quieras.</li>
          </ul>
        </div>

        <h2>1. Quién es el responsable</h2>
        <p>
          El responsable de tus datos soy yo, Raúl Dubón. Escríbeme a{" "}
          <a href={`mailto:${CORREO_CONTACTO}`}>{CORREO_CONTACTO}</a>. Mi domicilio: {DOMICILIO_PUBLICO}.
        </p>

        <h2>2. Qué datos recojo, para qué y por cuánto tiempo</h2>
        <p>Solo recojo lo necesario para cada cosa. No pido datos sensibles (salud, religión, ideología, etc.).</p>
        <ul>
          <li>
            <strong>Boletín.</strong> Tu correo (y tu nombre, si quieres). Sirven para avisarte por correo cada vez que
            publico un texto nuevo; el aviso sale automáticamente al publicar. Lo hago con tu consentimiento: primero te
            pido confirmar tu correo, y <strong>si no lo confirmas en 30 días lo borro</strong>. Una vez confirmado, lo
            conservo hasta que te des de baja; al darte de baja dejo de escribirte y guardo tu correo marcado como «dado
            de baja» para no volver a escribirte. Si quieres que lo borre por completo, pídemelo. De cada aviso solo
            guardo cuántos correos salieron y cuántos fallaron, no a quién.
          </li>
          <li>
            <strong>Compras y donaciones.</strong> Tu correo, tu nombre (si lo das) y el monto. Sirven para entregarte lo que
            compraste, enviarte el enlace de acceso, darte soporte y llevar mi registro de ventas. Los conservo mientras
            tengas acceso y el tiempo que la ley me exija para mis registros.
          </li>
          <li>
            <strong>Cotizaciones.</strong> Nombre, correo, organización, descripción y presupuesto. Sirven para responder tu
            solicitud. Los conservo mientras dure la conversación y mi registro de consultas.
          </li>
          <li>
            <strong>Comentarios.</strong> El nombre que escribas y tu comentario. <strong>Se publican</strong> en la página. No
            pido tu correo. Puedes pedirme que lo retire.
          </li>
          <li>
            <strong>Reacciones.</strong> Se guarda un identificador aleatorio en tu navegador para que no reacciones dos veces
            al mismo texto. No dice quién eres.
          </li>
          <li>
            <strong>Visitas.</strong> País aproximado, tipo de dispositivo, si hubo actividad en la página (sí o no, para
            distinguir personas de programas automáticos) y una huella de tu IP (ver abajo). Sirven para estadísticas y para no
            contar dos veces la misma visita. La huella de IP se borra <strong>como máximo a los 2 días</strong>;
            las estadísticas que quedan no te identifican.
          </li>
          <li>
            <strong>Descargas.</strong> Si descargas un texto, un libro, un recurso o un Excel, se anota cuál, la fecha, el país
            aproximado y si lo pediste desde un enlace de esta página; en los libros, también el tipo de dispositivo. No se
            guarda nada que te identifique. Si lo compraste, tu pedido lleva además la cuenta de las descargas usadas.
          </li>
          <li>
            <strong>Seguridad.</strong> Si alguien intenta abusar del sitio (muchos intentos, bots), se registra el tipo de
            evento, la página y una huella de IP durante unos <strong>30 días</strong>. Los contadores de límite de uso, que
            también usan una huella, se borran en uno o dos días como máximo.
          </li>
        </ul>
        <p>
          <strong>Sobre la «huella» de IP:</strong> es un código calculado con una clave secreta del servidor. No es tu IP y
          no se puede leer directamente. Nunca guardo tu IP ni tu correo «en claro» en los registros de seguridad.
        </p>

        <h2>3. El asistente de inteligencia artificial</h2>
        <ul>
          <li>
            Tu pregunta se envía a la infraestructura de <strong>Cloudflare (Workers AI)</strong> para generar la respuesta con
            base en los textos del sitio. No le envío tu IP ni tus cookies.
          </li>
          <li>
            <strong>No guardo el texto de tus preguntas ni de las respuestas.</strong> Solo se registran métricas anónimas
            (tiempos, si hubo error) durante unos <strong>7 días</strong>, que no contienen lo que escribiste.
          </li>
          <li>No se crea un perfil tuyo ni se usan tus conversaciones para publicidad.</li>
          <li>
            No escribas datos personales tuyos ni de otras personas (nombres, teléfonos, opiniones políticas o de salud):
            es una herramienta pública, no un canal privado.
          </li>
        </ul>

        <h3>Colaborar para mejorar el asistente (opcional)</h3>
        <p>
          Debajo de cada respuesta puedes marcar 👍 o 👎. Eso <strong>solo suma un contador anónimo</strong>: no guarda lo que
          escribiste. Después te ofrezco, si quieres, colaborar. Solo si <strong>marcas la casilla de aceptación</strong>,
          guardo:
        </p>
        <ul>
          <li>tu pregunta y la respuesta que recibiste, y un comentario tuyo si escribes uno;</li>
          <li>la fecha y la versión de este aviso que aceptaste.</li>
        </ul>
        <p>
          No guardo tu nombre, correo ni IP. Antes de guardar, el sistema tacha correos, teléfonos y DUI que detecte, pero no
          puede detectar nombres: por eso te pido no escribirlos. Uso estos aportes <strong>solo para revisarlos yo</strong> y
          mejorar las instrucciones, la búsqueda y las pruebas del asistente. No se usan para entrenar modelos ni se
          comparten con nadie.
        </p>
        <p>
          Se borran solos a los <strong>{RETENCION_APORTES_DIAS} días</strong>. Si prefieres, los borras antes con el código que
          te doy al enviarlos (yo no sé quién eres, así que sin el código no puedo encontrarlos). Si no aceptas, no se guarda
          nada y el asistente funciona igual.
        </p>
        <div id="borrar-aporte" className="scroll-mt-24">
          <p><strong>Borrar un aporte con tu código:</strong></p>
          <BorrarAporte />
        </div>

        <h2>4. Con quién se comparten los datos</h2>
        <p>
          No vendo ni cedo tus datos. Me apoyo en proveedores que los tratan por mi cuenta, solo para que el sitio funcione:
        </p>
        <ul>
          <li>
            <strong>PayPal</strong> — procesa pagos y donaciones. Su pantalla de pago te pide los datos de tu tarjeta y de
            facturación (correo, teléfono, nombre y dirección) y puede incluir abrir una cuenta de PayPal (contraseña, fecha de
            nacimiento y número de identificación). Esos datos los recoge y trata PayPal bajo su propio aviso de privacidad;
            yo no los veo ni los guardo.
          </li>
          <li><strong>Resend</strong> — envía los correos (accesos, confirmaciones, boletín) y recibe los que me escribes a la dirección de contacto.</li>
          <li><strong>Google (Gmail)</strong> — ahí me llegan los avisos del sitio: compras, donaciones, cotizaciones y quién me
            escribió, con el asunto pero sin el mensaje.</li>
          <li><strong>Supabase</strong> — aloja la base de datos y los archivos. Sus servidores están en el este de EE. UU.</li>
          <li><strong>Vercel</strong> — aloja el sitio. Sus funciones corren en el este de EE. UU.</li>
          <li><strong>Cloudflare</strong> — ejecuta el asistente de IA y guarda sus índices y los aportes.</li>
        </ul>
        <p>
          Esto significa que tus datos se guardan y procesan <strong>fuera de El Salvador</strong>. Cada proveedor tiene sus
          propias medidas de seguridad y su aviso de privacidad. Si tienes dudas sobre esto, escríbeme antes de dejar tus datos.
        </p>

        <h2>5. Cookies y almacenamiento en tu navegador</h2>
        <p>
          Solo uso lo funcional. <strong>No hay cookies de publicidad ni de seguimiento de terceros</strong>, ni analítica de
          terceros.
        </p>
        <ul>
          <li><strong>Acceso a lo que compraste</strong> (<code>acc_…</code>, <code>lib_…</code>, <code>rec_…</code>, <code>dash_…</code>): recuerda que ya pagaste. Solo existe si compraste. Dura 1 año.</li>
          <li><strong>Moneda de referencia</strong> (<code>moneda_ref</code>): recuerda la moneda en que quieres ver los precios. Dura 1 año.</li>
          <li><strong>Reacciones</strong> (<code>session_id</code> en el almacenamiento local): el identificador aleatorio de la sección 2. Lo puedes borrar desde tu navegador.</li>
          <li><strong>Juego</strong> (<code>observatorio:v3:…</code> en el almacenamiento local): tu partida y tus opciones. No sale de tu navegador y la puedes borrar desde ahí. Solo existe si jugaste.</li>
          <li><strong>Administración</strong> (<code>admin_auth</code>): solo para mi sesión de administrador. Dura 24 horas.</li>
        </ul>

        <h2>6. Cómo protejo tus datos</h2>
        <ul>
          <li>Toda la comunicación viaja cifrada (HTTPS).</li>
          <li>La base de datos no es pública: solo accede el sitio y yo, con credenciales propias.</li>
          <li>Las IP y los correos que se usan para limitar abusos se guardan como huellas con clave secreta y se borran en plazos cortos.</li>
          <li>El acceso de administración está protegido y la sesión caduca.</li>
          <li>Los datos de pago los maneja PayPal, no este sitio.</li>
        </ul>
        <p>
          Si hubiera una vulneración de seguridad que afecte tus datos, la notificaré a la Agencia de Ciberseguridad del Estado,
          a la Fiscalía General de la República y a las personas afectadas dentro de las <strong>72 horas</strong> siguientes a
          conocerla.
        </p>

        <h2>7. Tus derechos y cómo ejercerlos</h2>
        <p>Puedes pedirme, gratis:</p>
        <ul>
          <li><strong>Acceso:</strong> saber qué datos tuyos tengo y recibir una copia.</li>
          <li><strong>Rectificación:</strong> corregir datos inexactos o incompletos.</li>
          <li><strong>Cancelación (borrado) y olvido:</strong> que elimine tus datos.</li>
          <li><strong>Oposición y limitación:</strong> que deje de usarlos o los use solo para ciertos fines.</li>
          <li><strong>Portabilidad:</strong> recibirlos en un formato que puedas llevar a otro servicio.</li>
          <li><strong>Retirar tu consentimiento</strong> cuando quieras, sin efecto sobre lo ya hecho.</li>
        </ul>
        <p>
          <strong>Cómo:</strong> escríbeme a <a href={`mailto:${CORREO_CONTACTO}`}>{CORREO_CONTACTO}</a> diciendo quién eres y cómo
          responderte, qué derecho quieres ejercer y sobre qué datos. Para protegerte, puedo pedirte una prueba de que eres
          la persona titular (por ejemplo, que escribas desde el mismo correo que usaste). Es gratis; solo si pides copias
          físicas o envíos podría cobrarse el costo de reproducción o envío.
        </p>
        <ul>
          <li><strong>Boletín:</strong> cada correo trae un enlace para darte de baja al instante.</li>
          <li><strong>Aportes al asistente:</strong> los borras al instante con tu código (sección 3).</li>
          <li><strong>Retirar un consentimiento en otro caso:</strong> lo atiendo en un máximo de 5 días hábiles.</li>
          <li><strong>Cualquier otra solicitud:</strong> te respondo en un máximo de 20 días hábiles (se puede prorrogar hasta otros 20 por causa justificada, y te avisaré). Si no puedo atenderla, te explico por escrito el motivo.</li>
        </ul>
        <p>
          Si crees que no atendí bien tu solicitud, puedes presentar una denuncia ante la{" "}
          <strong>Agencia de Ciberseguridad del Estado (ACE)</strong>, que es la autoridad en esta materia.
        </p>

        <h2>8. Menores de edad</h2>
        <p>
          El sitio no está dirigido a niñas, niños ni adolescentes. Si eres menor de edad, pide a tu madre, padre o tutor que
          te acompañe antes de dejar datos.
        </p>

        <h2>9. Visitas desde otros países</h2>
        <p>
          Este aviso está pensado para la ley salvadoreña. Si me escribes desde otro país, puedes pedirme lo mismo por el mismo
          medio.
        </p>

        <h2>10. Cambios a este aviso</h2>
        <p>
          Si algo importante cambia, actualizo la fecha y la versión que ves arriba. Si el cambio afecta a quienes están
          suscritos, también se lo aviso por correo.
        </p>

        <h2>11. Marco legal</h2>
        <p>
          Este aviso está redactado teniendo presente la <strong>Ley para la Protección de Datos Personales</strong> de El
          Salvador (Decreto Legislativo n.° 144 de 2024) y su reforma (Decreto Legislativo n.° 659 de 2026). Sigue en revisión
          y puede ajustarse.
        </p>
      </div>
    </div>
  );
}
