import Image from "next/image";
import Link from "next/link";
import { formatFecha } from "@/lib/utils";

interface Props {
  /** Nivel del título, según el encabezado bajo el que esté la tarjeta. */
  titulo: "h3" | "h4";
  infografia: { slug: string; titulo: string; publicarAt: Date | string | null; paginas: { imageUrl: string }[] };
  /** La primera imagen que se ve al abrir la página. */
  prioritaria?: boolean;
  /** Las que quedan fuera de la pantalla: se cargan al acercarse. */
  diferida?: boolean;
}

export default function TarjetaInfografia({ infografia: i, titulo: Titulo, prioritaria, diferida }: Props) {
  return (
    <Link href={`/comics/${i.slug}`} className="group block h-full">
      <article className="flex h-full flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition-shadow group-hover:shadow-md group-hover:shadow-zinc-200/60">
        {/* Copia reducida, y solo la parte de arriba; el título va en texto, justo debajo. */}
        <Image
          src={i.paginas[0].imageUrl}
          alt=""
          width={1080}
          height={1350}
          fetchPriority={prioritaria ? "high" : undefined}
          loading={diferida ? "lazy" : "eager"}
          sizes="(min-width: 1152px) 258px, (min-width: 768px) 25vw, 50vw"
          className="aspect-4/5 w-full border-b border-zinc-100 object-cover object-top"
        />
        <Titulo className="p-3 font-serif text-base font-semibold leading-snug text-zinc-900 transition-colors group-hover:text-amber-700 lg:p-4 lg:text-lg">
          {i.titulo}
        </Titulo>
        {i.publicarAt && <p className="mt-auto px-3 pb-3 text-xs text-zinc-600 lg:px-4 lg:pb-4">{formatFecha(i.publicarAt)}</p>}
      </article>
    </Link>
  );
}
