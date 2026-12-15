import { headers } from "next/headers";

interface Props {
  data: Record<string, unknown> | Record<string, unknown>[];
}

export default async function JsonLd({ data }: Props) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      // "<" escapado: un título con "</script>" no puede cerrar la etiqueta (sigue siendo JSON válido).
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
