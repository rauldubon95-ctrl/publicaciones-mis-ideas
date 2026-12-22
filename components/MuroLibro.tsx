"use client";
import MuroPagoBase from "./MuroPagoBase";
import { LIMITE_DESCARGAS, VENTANA_ACCESO_DIAS } from "@/lib/accesoComun";

interface Props {
  libroId: string;
  titulo: string;
  precioCentavos: number;
}

export default function MuroLibro({ libroId, titulo, precioCentavos }: Props) {
  const precio = (precioCentavos / 100).toFixed(2);
  return (
    <MuroPagoBase
      id={libroId}
      idField="libroId"
      endpoint="/api/libros/comprar"
      titulo={titulo}
      heading={`Comprar por $${precio} USD`}
      descripcionAntes="Compras el PDF de "
      descripcionDespues={`. El enlace te llega por correo y funciona en cualquier dispositivo durante ${VENTANA_ACCESO_DIAS} días, con un máximo de ${LIMITE_DESCARGAS} descargas.`}
      botonLabel={`Comprar por $${precio} USD`}
      precioCentavos={precioCentavos}
    />
  );
}
