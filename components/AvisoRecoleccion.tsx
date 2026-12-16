import Link from "next/link";

// Aviso breve que acompaña a cada formulario que recoge datos personales: dice,
// antes de enviar, para qué se usan y enlaza al aviso de privacidad completo.
// La ley salvadoreña de protección de datos pide informar ANTES de recoger los datos
// y en lenguaje claro y corto; el detalle vive en /privacidad.

export type FinalidadRecoleccion = "boletin" | "comentario" | "cotizacion" | "compra" | "donacion";

const TEXTOS: Record<FinalidadRecoleccion, string> = {
  boletin:
    "Usaré tu correo solo para enviarte el boletín; primero te pediré confirmarlo. Puedes darte de baja cuando quieras.",
  comentario:
    "Tu nombre y tu comentario se publican en esta página; no pido tu correo. No escribas datos personales que no quieras hacer públicos.",
  cotizacion: "Usaré estos datos solo para responder tu solicitud.",
  compra:
    "Usaré tu correo para entregarte tu compra. El pago lo procesa PayPal: su pantalla te pedirá los datos de tu tarjeta y de facturación (y puede ofrecerte abrir una cuenta). Esos datos los recoge PayPal; este sitio no los ve ni los guarda.",
  donacion:
    "Usaré tu nombre y correo (si los dejas) solo para agradecerte y registrar tu donación. El pago lo procesa PayPal: su pantalla te pedirá los datos de tu tarjeta y de facturación (y puede ofrecerte abrir una cuenta). Esos datos los recoge PayPal; este sitio no los ve ni los guarda.",
};

export default function AvisoRecoleccion({
  finalidad,
  className = "text-xs text-zinc-500",
  enlaceClassName = "underline underline-offset-2 hover:text-zinc-800",
}: {
  finalidad: FinalidadRecoleccion;
  className?: string;
  enlaceClassName?: string;
}) {
  return (
    <p className={className}>
      {TEXTOS[finalidad]}{" "}
      <Link href="/privacidad" className={enlaceClassName}>
        Aviso de privacidad
      </Link>
      .
    </p>
  );
}
