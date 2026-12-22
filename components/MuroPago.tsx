"use client";
import MuroPagoBase from "./MuroPagoBase";
import { VENTANA_ACCESO_DIAS } from "@/lib/accesoComun";

interface Props {
  publicacionId: string;
  titulo: string;
  precioCentavos: number;
}

export default function MuroPago({ publicacionId, titulo, precioCentavos }: Props) {
  const precio = (precioCentavos / 100).toFixed(2);
  return (
    <MuroPagoBase
      id={publicacionId}
      idField="publicacionId"
      endpoint="/api/comprar"
      titulo={titulo}
      heading={`Continúa leyendo por $${precio} USD`}
      descripcionAntes="Compra única para leer "
      descripcionDespues={` durante ${VENTANA_ACCESO_DIAS} días. El enlace para abrirlo te llega por correo.`}
      botonLabel={`Comprar acceso por $${precio}`}
      conDegradado
      precioCentavos={precioCentavos}
    />
  );
}
