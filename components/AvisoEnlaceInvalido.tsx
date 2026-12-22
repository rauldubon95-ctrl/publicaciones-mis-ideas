// Quien abre un enlace de compra que no existe, o cuyo pago aún no se confirma, llega al listado con
// `?acceso=invalido` (rutas app/leer/*). Sin este aviso no sabría por qué no ve lo que compró.
export default function AvisoEnlaceInvalido({ acceso }: { acceso?: string | string[] }) {
  if (acceso !== "invalido") return null;
  return (
    <div role="status" className="mb-10 border border-amber-200 bg-amber-50 rounded-sm px-4 py-3 text-sm leading-relaxed text-amber-900">
      <p className="font-medium">Este enlace de acceso no funciona.</p>
      <p className="mt-1">
        Puede que el pago todavía no se haya confirmado o que el enlace esté incompleto. Si acabas de pagar, espera unos
        minutos y vuelve a abrir el enlace que te llegó. Si sigue igual, escríbeme (mi correo está al pie de esta página) y lo resolvemos.
      </p>
    </div>
  );
}
