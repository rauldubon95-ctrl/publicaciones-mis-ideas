import { encode } from "uqr";

// Código QR como SVG, generado EN EL SERVIDOR al renderizar la página:
//  · no usa servicios externos (nada de «api de QR» que vea tus enlaces),
//  · no manda JavaScript al navegador,
//  · apunta DIRECTO al valor que se le da (sin pasar por una ruta propia que
//    redirija), así que no crea ninguna URL nueva en el sitio.
// Se dibuja con elementos SVG de React (un solo <path>), no con HTML inyectado.

interface Props {
  /** Lo que codifica el QR (una URL). */
  valor: string;
  /** Texto para lectores de pantalla. */
  descripcion: string;
  /** Lado en píxeles del dibujo (se escala; el SVG es vectorial). */
  tamano?: number;
  className?: string;
}

// El estándar pide una zona en blanco de 4 módulos alrededor; sin ella algunos
// lectores fallan sobre fondos que no son blancos.
const ZONA_SILENCIOSA = 4;

export default function CodigoQR({ valor, descripcion, tamano = 144, className }: Props) {
  // Nivel de corrección «M» (~15 %): buen equilibrio entre densidad y tolerancia a
  // pantallas con brillo o reflejos. border: 0 porque la zona en blanco va en el viewBox.
  const { size, data } = encode(valor, { ecc: "M", border: 0 });

  // Un trazo por tramo continuo de módulos oscuros de cada fila (path corto).
  let d = "";
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (!data[y][x]) {
        x++;
        continue;
      }
      let largo = 1;
      while (x + largo < size && data[y][x + largo]) largo++;
      d += `M${x} ${y}h${largo}v1h-${largo}z`;
      x += largo;
    }
  }

  const lado = size + ZONA_SILENCIOSA * 2;
  return (
    <svg
      role="img"
      aria-label={descripcion}
      viewBox={`${-ZONA_SILENCIOSA} ${-ZONA_SILENCIOSA} ${lado} ${lado}`}
      width={tamano}
      height={tamano}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect x={-ZONA_SILENCIOSA} y={-ZONA_SILENCIOSA} width={lado} height={lado} fill="#fff" />
      <path d={d} fill="#18181b" />
    </svg>
  );
}
